import { FinalizeAssetInput, decideLivePhrase, decidePhoto, decideVoiceSample } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { BUCKET_ASSETS, BUCKET_VERIFICATION, downloadBytes, removeObjects, requireCreator } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { faceMatcher, voiceVerifier } from "@/lib/verification/providers";

/**
 * POST /api/creator/assets/:id/finalize — match an uploaded asset against the verified creator.
 *  photo:             exactly one face, and it is the verified creator (spec 12.2)
 *  voice_live_phrase: the fresh random phrase was actually spoken
 *  voice_sample:      same speaker as the accepted live phrase, 1–3 minutes
 * Rejected files are deleted immediately: we never keep other people's faces or voices.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/creator/assets/[id]/finalize">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, FinalizeAssetInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;
  const { id } = await ctx.params;

  const admin = supabaseAdmin();
  const { data: asset } = await admin
    .from("creator_assets")
    .select("id, kind, status, storage_path, content_type, challenge_id")
    .eq("id", id)
    .eq("creator_id", c.creator.id)
    .maybeSingle();
  if (!asset) return apiError(404, "not_found", "Upload not found");
  if (asset.status !== "pending") return apiError(409, "already_checked", "Already checked");

  const file = await downloadBytes(BUCKET_ASSETS, asset.storage_path);
  if (!file) return apiError(400, "file_missing", "The upload did not finish");

  const hint = asset.storage_path;
  let update: Record<string, unknown>;
  let reason: string;

  if (asset.kind === "photo") {
    const reference = c.creator.reference_face_s3_key
      ? await downloadBytes(BUCKET_VERIFICATION, c.creator.reference_face_s3_key)
      : null;
    if (!reference) return apiError(409, "no_reference", "Verify your identity again");
    const faces = faceMatcher();
    const match = await faces.compare(reference, file, hint);
    const d = decidePhoto(match);
    reason = d.reason;
    update = { checked_by: faces.name, status: d.status, face_match_similarity: match.similarity, rejection_reason: d.status === "rejected" ? d.reason : null };
  } else if (asset.kind === "voice_live_phrase") {
    const { data: ch } = await admin
      .from("voice_phrase_challenges")
      .select("id, phrase, locale, expires_at, used_at")
      .eq("id", asset.challenge_id!)
      .single();
    if (!ch) return apiError(400, "bad_challenge", "Get a new phrase and try again");
    const voice = voiceVerifier();
    const transcript = await voice.transcribe(file, {
      contentType: asset.content_type ?? "audio/webm",
      locale: ch.locale,
      expectedPhrase: ch.phrase,
      hint,
    });
    const d = decideLivePhrase({
      phrase: ch.phrase,
      transcript,
      expiresAt: new Date(ch.expires_at),
      usedAt: ch.used_at ? new Date(ch.used_at) : null,
    });
    await admin.from("voice_phrase_challenges").update({ used_at: new Date().toISOString() }).eq("id", ch.id);
    reason = d.reason;
    update = { checked_by: voice.name, status: d.status, rejection_reason: d.status === "rejected" ? d.reason : null };
  } else if (asset.kind === "voice_sample") {
    const { data: live } = await admin
      .from("creator_assets")
      .select("storage_path")
      .eq("creator_id", c.creator.id)
      .eq("kind", "voice_live_phrase")
      .eq("status", "accepted")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const reference = live ? await downloadBytes(BUCKET_ASSETS, live.storage_path) : null;
    if (!reference) return apiError(409, "live_phrase_first", "Record the live phrase first");
    const voice = voiceVerifier();
    const score = await voice.speakerSimilarity(reference, file, hint);
    const d = decideVoiceSample({ speakerScore: score, durationSeconds: body.data.durationSeconds ?? 0 });
    reason = d.reason;
    update = {
      checked_by: voice.name,
      status: d.status,
      speaker_match_score: score,
      duration_seconds: body.data.durationSeconds ?? null,
      rejection_reason: d.status === "rejected" ? d.reason : null,
    };
  } else {
    return apiError(400, "unsupported", "This upload type is not checked here");
  }

  if (update.status === "rejected") await removeObjects(BUCKET_ASSETS, [asset.storage_path]);
  const { error } = await admin
    .from("creator_assets")
    .update({ ...update, byte_size: file.byteLength })
    .eq("id", asset.id);
  if (error) return apiError(500, "update_failed", error.message);

  return Response.json({ id: asset.id, status: update.status, reason });
}
