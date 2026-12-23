import "server-only";
import { BuildError, IMAGE_COST_USD, TOGETHER_COST_USD, addFan, generatePhoto, speak } from "@twinme/ai";
import { DEFAULT_PHOTOS_PER_FAN_PER_DAY, DEFAULT_VOICE_PER_FAN_PER_DAY, decidePhoto, decideTogether, type PhotoOptions } from "@twinme/shared";
import { BUCKET_VERIFICATION, downloadBytes, removeObjects, uploadBytes } from "./creator";
import { missingKeys } from "./identity";
import { markAsAi } from "./provenance";
import { supabaseAdmin } from "./supabase/admin";
import { faceMatcher } from "./verification/providers";
import { unsafeLabels } from "./verification/rekognition";

const BUCKET = "generated-media";

export async function signMedia(path: string): Promise<string | null> {
  const { data } = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

async function save(mediaId: string, path: string, bytes: Uint8Array, type: string, extra: object) {
  await uploadBytes(BUCKET, path, bytes, type);
  const { data, error } = await supabaseAdmin().rpc("finish_media", { p_media: mediaId, p_path: path, ...extra });
  if (error || data !== true) {
    await removeObjects(BUCKET, [path]);
    throw new BuildError(error ? "provider_failed" : "unavailable", error?.message);
  }
}
async function failed(mediaId: string, e: unknown): Promise<never> {
  await supabaseAdmin().rpc("fail_media", { p_media: mediaId, p_error: String(e instanceof Error ? e.message : e) });
  throw e;
}

/** What this fan can ask this creator for, also counting what isn't connected here. */
export async function photoOptions(fanId: string, creatorId: string): Promise<PhotoOptions> {
  const { data, error } = await supabaseAdmin().rpc("photo_options", { p_fan: fanId, p_creator: creatorId, p_daily_limit: DEFAULT_PHOTOS_PER_FAN_PER_DAY });
  if (error) throw new Error(error.message);
  const o = data[0]!;
  return { photos: o.photos && !missingKeys("appearance").length, situations: o.situations, together: o.together, hasSelfie: o.has_selfie, leftToday: o.left_today };
}

/** `situation` must come from describeSituation() or writeTwinReply(): both check it. */
export type PhotoAsk = { sceneId: string; together: boolean } | { situation: string; together: boolean };

/**
 * A photo of one creator for one fan: made with that creator's own trained model, then checked again. It is only delivered
 * if a real face check says it shows this creator and nobody else (or exactly this creator and this fan), nothing unsafe
 * is in it, and it carries both AI marks. The chat shows it as being made from the start.
 */
export async function makePhoto(fanId: string, creatorId: string, want: PhotoAsk): Promise<{ id: string; url: string | null }> {
  if (missingKeys("appearance").length) throw new BuildError("photos_unavailable");
  const db = supabaseAdmin();
  const { data, error } = await db.rpc("request_photo", {
    p_fan: fanId, p_creator: creatorId, p_daily_limit: DEFAULT_PHOTOS_PER_FAN_PER_DAY, p_together: want.together,
    p_scene: ("sceneId" in want ? want.sceneId : null) as string, p_situation: "situation" in want ? want.situation : undefined,
  });
  if (error) throw new BuildError(error.message);
  const ask = data[0]!;
  try {
    const { data: creator } = await db.from("creators").select("reference_face_s3_key").eq("id", creatorId).single();
    const [reference, selfie] = await Promise.all([creator?.reference_face_s3_key, ask.selfie_path].map((p) => (p ? downloadBytes(BUCKET_VERIFICATION, p) : null)));
    const faces = faceMatcher();
    if (!reference || !faces.real) throw new BuildError("photos_unavailable");
    let similarity: number | null, fanSimilarity: number | undefined;
    let { image, prompt } = await generatePhoto({ loraUrl: ask.lora_url, trigger: ask.trigger_word, scene: ask.scene_prompt });
    const alone = await faces.compare(reference, image);
    const d = decidePhoto(alone);
    if (d.status !== "accepted") throw new BuildError("not_the_creator", `${d.reason} ${alone.similarity ?? ""}`);
    similarity = alone.similarity;
    if (want.together) {
      if (!selfie) throw new BuildError("selfie_needed");
      // A picture of the creator isn't a selfie, and both faces would match the same person.
      if (((await faces.compare(reference, selfie)).similarity ?? 0) >= 80) throw new BuildError("selfie_not_you");
      ({ image, prompt } = await addFan({ photo: image, selfie, scene: ask.scene_prompt }));
      const [c, f] = await Promise.all([faces.compare(reference, image), faces.compare(selfie, image)]);
      const both = decideTogether({ creator: c, fan: f });
      if (!both.ok) throw new BuildError("not_both", `${both.reason} ${c.similarity ?? ""} ${f.similarity ?? ""}`);
      similarity = c.similarity;
      fanSimilarity = f.similarity!;
    }
    const unsafe = await unsafeLabels(image);
    if (unsafe.length) throw new BuildError("unsafe_image", unsafe.join(", "));
    const marked = await markAsAi(image);
    const path = `${fanId}/${ask.media_id}.jpg`;
    await save(ask.media_id, path, marked.image, "image/jpeg", {
      p_prompt: prompt, p_manifest: marked.manifestId, p_similarity: similarity, p_fan_similarity: fanSimilarity, p_cost: want.together ? TOGETHER_COST_USD : IMAGE_COST_USD,
    });
    return { id: ask.media_id, url: await signMedia(path) };
  } catch (e) {
    return failed(ask.media_id, e);
  }
}

/** One message of the creator's AI, read in that creator's own cloned voice. Made once, then replayed. */
export async function makeVoice(fanId: string, messageId: string): Promise<{ id: string; url: string | null }> {
  if (missingKeys("voice").length) throw new BuildError("voice_unavailable");
  const { data, error } = await supabaseAdmin().rpc("request_voice", { p_fan: fanId, p_message: messageId, p_daily_limit: DEFAULT_VOICE_PER_FAN_PER_DAY });
  if (error) throw new BuildError(error.message);
  const ask = data[0]!;
  if (ask.ready_path) return { id: ask.media_id, url: await signMedia(ask.ready_path) };
  try {
    const path = `${fanId}/${ask.media_id}.mp3`;
    await save(ask.media_id, path, await speak({ voiceId: ask.voice_id, text: ask.text_to_say }), "audio/mpeg", {});
    return { id: ask.media_id, url: await signMedia(path) };
  } catch (e) {
    return failed(ask.media_id, e);
  }
}
