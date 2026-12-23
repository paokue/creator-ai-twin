import "server-only";
import {
  BuildError, IMAGE_PROVIDER, VOICE_PROVIDER, appearanceTraining, buildPersonality, cloneVoice, deleteAppearance, deleteVoice, discardTraining,
  imageProviderReady, missingMaterials, speakerCheckReady, stillBacked, startAppearanceTraining, triggerWord, voiceProviderReady, type ChatIdentity,
} from "@twinme/ai";
import {
  CREATOR_PERMISSIONS, MIN_TRAINING_PHOTOS, Material, Personality, SPEAKER_MATCH_THRESHOLD, SYSTEM_PERMISSIONS, decidePhoto,
  type CreatorPermission, type IdentitySystem,
} from "@twinme/shared";
import { strToU8, zipSync } from "fflate";
import sharp from "sharp";
import { BUCKET_ASSETS, BUCKET_VERIFICATION, downloadBytes, removeObjects, type CreatorRow } from "./creator";
import { provenanceReady } from "./provenance";
import { supabaseAdmin } from "./supabase/admin";
import { faceMatcher, voiceVerifier } from "./verification/providers";
import { rekognitionReady } from "./verification/rekognition";

/**
 * One creator's digital identity: three systems built only from their own checked materials. A build is "ready" only
 * when the provider really finished, and the database refuses another creator's materials (digital_identity migration).
 */
const STUCK_AFTER_MS = 15 * 60_000;

function ok<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** Keys that are not set yet, per system. Not empty: that system can't be built or used here. */
export function missingKeys(system: IdentitySystem): string[] {
  const need: [boolean, string][] =
    system === "personality" ? [[Boolean(process.env.ANTHROPIC_API_KEY), "ANTHROPIC_API_KEY"]]
    : system === "appearance" ? [[imageProviderReady(), "FAL_KEY"], [rekognitionReady(), "AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY"], [provenanceReady(), "C2PA_SIGNING_CERT, C2PA_SIGNING_KEY"]]
    : [[voiceProviderReady(), "ELEVENLABS_API_KEY"], [speakerCheckReady() || !voiceProviderReady(), "PYANNOTE_API_KEY"], [Boolean(process.env.ELEVENLABS_TTS_MODEL), "ELEVENLABS_TTS_MODEL"], [Boolean(process.env.ELEVENLABS_TTS_MODEL_VI), "ELEVENLABS_TTS_MODEL_VI"], [Boolean(process.env.ELEVENLABS_STT_MODEL), "ELEVENLABS_STT_MODEL"]];
  return need.flatMap(([there, name]) => (there ? [] : [name]));
}

// ---------- reading ----------
/** What the creator's AI may know and sound like. null: not built, or not permitted (any more). */
export async function chatIdentity(creatorId: string): Promise<ChatIdentity | null> {
  const [row] = ok(await supabaseAdmin().rpc("chat_identity", { p_creator: creatorId })) as {
    creator_id: string; name: string; personality: unknown; languages: string[] | null; approved_topics: string[]; topics_to_avoid: string[] | null; sources: unknown;
  }[];
  if (!row) return null;
  const materials = Material.array().parse(row.sources);
  // Every material was deleted since the build: nothing left to speak from.
  if (materials.length === 0) return null;
  return {
    creatorId: row.creator_id, name: row.name, languages: row.languages ?? [], approvedTopics: row.approved_topics,
    topicsToAvoid: row.topics_to_avoid ?? [], personality: stillBacked(Personality.parse(row.personality), materials), materials,
  };
}

type MaterialRow = Material & { updated_at: string | null; created_at: string };
const materialsOf = async (creatorId: string) =>
  ok(await supabaseAdmin().from("persona_sources").select("id, creator_id, source, title, content, created_at, updated_at")
    .eq("creator_id", creatorId).not("excluded", "is", true).order("created_at")) as MaterialRow[];

export async function permissionsOf(profileId: string): Promise<Record<CreatorPermission, { granted: boolean; at: string | null }>> {
  const rows = ok(await supabaseAdmin().from("consents").select("consent_type, granted, created_at").eq("profile_id", profileId)
    .in("consent_type", [...CREATOR_PERMISSIONS]).order("created_at", { ascending: false })) as { consent_type: string; granted: boolean; created_at: string }[];
  return Object.fromEntries(CREATOR_PERMISSIONS.map((p) => {
    const last = rows.find((r) => r.consent_type === p);
    return [p, { granted: last?.granted ?? false, at: last?.created_at ?? null }];
  })) as Record<CreatorPermission, { granted: boolean; at: string | null }>;
}

type Build = { id: string; system: IdentitySystem; status: string; source_ids: string[]; error: string | null; started_at: string; finished_at: string | null; result: unknown };

/** Everything the creator's dashboard shows. Model addresses and voice ids stay on the server. */
export async function identityState(creator: CreatorRow) {
  const db = supabaseAdmin();
  await syncBuilds(creator.id);
  const [permissions, materials, builds, assets, profile, twin, publish] = await Promise.all([
    permissionsOf(creator.profile_id),
    materialsOf(creator.id),
    db.from("identity_builds").select("id, system, status, source_ids, error, started_at, finished_at, result").eq("creator_id", creator.id).order("started_at", { ascending: false }).limit(60).then(ok) as Promise<Build[]>,
    db.from("creator_assets").select("id, kind, created_at").eq("creator_id", creator.id).eq("status", "accepted").then(ok) as Promise<{ id: string; kind: string }[]>,
    db.from("creators").select("professional_name, category, profiles!inner(display_name, avatar_url)").eq("id", creator.id).single().then(ok),
    db.from("twins").select("status, languages, approved_topics, topics_to_avoid, admin_hold_at").eq("creator_id", creator.id).maybeSingle().then(ok),
    db.from("publish_requests").select("status, created_at, reviewed_at, review_note").eq("creator_id", creator.id).order("created_at", { ascending: false }).limit(1).maybeSingle().then(ok),
  ]);
  const photos = assets.filter((a) => a.kind === "photo"), voice = assets.filter((a) => a.kind === "voice_sample");
  const missing = { personality: missingMaterials(materials) as string[], appearance: photos.length < MIN_TRAINING_PHOTOS ? ["photos"] : [], voice: voice.length ? [] : ["recordings"] };
  const current = { personality: materials.map((m) => m.id), appearance: photos.map((a) => a.id), voice: voice.slice(-2).map((a) => a.id) };

  const system = (name: IdentitySystem) => {
    const mine = builds.filter((b) => b.system === name);
    const ready = mine.find((b) => b.status === "ready"), last = mine[0];
    const allowed = SYSTEM_PERMISSIONS[name].every((p) => permissions[p].granted);
    const changed = Boolean(ready) && (ready!.source_ids.some((id) => !current[name].includes(id)) || current[name].some((id) => !ready!.source_ids.includes(id))
      || (name === "personality" && materials.some((m) => m.updated_at && m.updated_at > ready!.started_at)));
    return {
      allowed,
      needs: SYSTEM_PERMISSIONS[name].filter((p) => !permissions[p].granted),
      missing: missing[name],
      connected: missingKeys(name).length === 0,
      state: mine.some((b) => b.status === "processing") ? "processing" : ready && allowed ? "ready" : last?.status === "failed" ? "failed" : "none",
      changed,
      error: last?.status === "failed" ? last.error?.split(":")[0] ?? "failed" : null,
      builtFrom: ready?.source_ids.length ?? 0,
      builtAt: ready?.finished_at ?? null,
    } as const;
  };
  const ready = builds.find((b) => b.system === "personality" && b.status === "ready");
  const who = profile as unknown as { professional_name: string | null; category: string | null; profiles: { display_name: string; avatar_url: string | null } };
  return {
    profile: {
      professionalName: who.professional_name ?? who.profiles.display_name, avatarUrl: who.profiles.avatar_url, category: who.category, languages: twin?.languages ?? [],
      approvedTopics: twin?.approved_topics ?? [], topicsToAvoid: twin?.topics_to_avoid ?? [],
    },
    status: twin?.status ?? "draft",
    onHold: Boolean(twin?.admin_hold_at),
    permissions,
    materials: materials.map(({ id, source, title, content }) => ({ id, kind: source, title, content })),
    systems: { personality: system("personality"), appearance: system("appearance"), voice: system("voice") },
    /** What the build understood, so the creator can check it, with how many materials back each point. */
    learned: ready ? Personality.parse(ready.result) : null,
    publish: publish && { status: publish.status, at: publish.created_at, note: publish.status === "rejected" ? publish.review_note : null },
  };
}
export type IdentityState = Awaited<ReturnType<typeof identityState>>;

// ---------- building ----------
/** Checks and starts a build. The long part is returned as `work`, to run after the response. */
export async function startBuild(creator: CreatorRow, system: IdentitySystem): Promise<{ work: () => Promise<void> }> {
  const db = supabaseAdmin();
  const keys = missingKeys(system);
  if (keys.length) throw new BuildError("provider_missing", keys.join(", "));
  const permissions = await permissionsOf(creator.profile_id);
  if (!SYSTEM_PERMISSIONS[system].every((p) => permissions[p].granted)) throw new BuildError("consent_required");
  const begin = async (provider: string, sources: string[]) => {
    const { data, error } = await db.rpc("start_identity_build", { p_creator: creator.id, p_system: system, p_provider: provider, p_sources: sources });
    if (error) throw new BuildError(error.code === "23505" ? "already_running" : error.message);
    return data as string;
  };

  if (system === "personality") {
    const materials = await materialsOf(creator.id);
    if (missingMaterials(materials).length) throw new BuildError("need_material");
    const who = ok(await db.from("creators").select("professional_name, profiles!inner(display_name)").eq("id", creator.id).single()) as unknown as { professional_name: string | null; profiles: { display_name: string } };
    const id = await begin("claude", materials.map((m) => m.id));
    return { work: () => guard(id, async () => {
      const result = await buildPersonality({ creatorId: creator.id, name: who.professional_name ?? who.profiles.display_name, materials });
      await finish(id, null, result);
    }) };
  }

  if (system === "appearance") {
    const photos = await checkedPhotos(creator);
    if (photos.length < MIN_TRAINING_PHOTOS) throw new BuildError("need_photos");
    const id = await begin(IMAGE_PROVIDER, photos.map((p) => p.id));
    return { work: () => guard(id, async () => {
      const files: Record<string, Uint8Array> = {};
      for (const [i, p] of photos.entries()) {
        const bytes = await downloadBytes(BUCKET_ASSETS, p.storage_path);
        if (!bytes) throw new BuildError("need_photos", "a photo is missing");
        files[`${i + 1}.jpg`] = await sharp(bytes).rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer();
        files[`${i + 1}.txt`] = strToU8("a photo of [trigger]");
      }
      const { requestId } = await startAppearanceTraining({ creatorId: creator.id, zip: zipSync(files, { level: 0 }) });
      const still = ok(await db.from("identity_builds").update({ provider_ref: requestId }).eq("id", id).eq("status", "processing").select("id"));
      // Permission taken back while uploading.
      if (!still?.length) await db.from("pending_removals").insert({ provider: `${IMAGE_PROVIDER}:request`, ref: requestId });
    }) };
  }

  const samples = (await checkedRecordings(creator)).slice(-2); // the provider works best with one to three minutes
  if (!samples.length) throw new BuildError("need_recordings");
  const id = await begin(VOICE_PROVIDER, samples.map((s) => s.id));
  return { work: () => guard(id, async () => {
    const files = await Promise.all(samples.map(async (s) => {
      const bytes = await downloadBytes(BUCKET_ASSETS, s.storage_path);
      if (!bytes) throw new BuildError("need_recordings", "a recording is missing");
      return { bytes, type: s.content_type ?? "audio/mp4", name: s.storage_path.split("/").pop()! };
    }));
    const { voiceId } = await cloneVoice({ creatorId: creator.id, samples: files });
    await finish(id, voiceId, {}, voiceId);
  }) };
}

async function guard(buildId: string, work: () => Promise<void>) {
  try {
    await work();
  } catch (e) {
    console.error("identity build failed:", e instanceof Error ? e.message : e);
    await fail(buildId, e instanceof BuildError ? e.message : `provider_failed: ${e instanceof Error ? e.message : e}`);
  }
}
const fail = (buildId: string, error: string) =>
  supabaseAdmin().from("identity_builds").update({ status: "failed", error: error.slice(0, 500), finished_at: new Date().toISOString() }).eq("id", buildId).eq("status", "processing");

/** Records a finished build. If it was stopped meanwhile, what the provider made (`made`) is queued for deletion. */
async function finish(buildId: string, ref: string | null, result: object, made?: string) {
  const db = supabaseAdmin();
  const { data, error } = await db.rpc("finish_identity_build", { p_build: buildId, p_ref: ref as string, p_result: result as never });
  if (data === true) return workOffRemovals(); // the version it replaces
  const build = ok(await db.from("identity_builds").select("status, provider").eq("id", buildId).maybeSingle());
  if (made && build && build.status !== "ready") await db.from("pending_removals").insert({ provider: build.provider, ref: made });
  if (error) {
    await fail(buildId, error.message); // or it would be tried forever
    throw new BuildError(error.message);
  }
  await workOffRemovals();
}

type Asset = { id: string; storage_path: string; content_type: string | null; checked_by: string | null };
const accepted = async (creatorId: string, kind: string) =>
  ok(await supabaseAdmin().from("creator_assets").select("id, storage_path, content_type, checked_by").eq("creator_id", creatorId).eq("kind", kind)
    .eq("status", "accepted").order("created_at")) as Asset[];

async function reject(asset: Asset, reason: string) {
  await supabaseAdmin().from("creator_assets").update({ status: "rejected", rejection_reason: reason }).eq("id", asset.id);
  await removeObjects(BUCKET_ASSETS, [asset.storage_path]);
}

/** Photos that a real face check says are this creator. Anything only the local stand-in saw is checked now. */
async function checkedPhotos(creator: CreatorRow): Promise<Asset[]> {
  const faces = faceMatcher();
  if (!faces.real) throw new BuildError("provider_missing", "face check");
  const reference = creator.reference_face_s3_key ? await downloadBytes(BUCKET_VERIFICATION, creator.reference_face_s3_key) : null;
  if (!reference) throw new BuildError("no_reference");
  const photos = await accepted(creator.id, "photo"), good: Asset[] = [];
  for (let i = 0; i < photos.length; i += 5) {
    await Promise.all(photos.slice(i, i + 5).map(async (p) => {
      if (p.checked_by === faces.name) return good.push(p);
      const bytes = await downloadBytes(BUCKET_ASSETS, p.storage_path);
      const match = bytes ? await faces.compare(reference, bytes) : { faceCount: 0, similarity: null };
      const d = decidePhoto(match);
      if (d.status === "rejected") return reject(p, d.reason);
      ok(await supabaseAdmin().from("creator_assets").update({ checked_by: faces.name, face_match_similarity: match.similarity }).eq("id", p.id));
      good.push(p);
    }));
  }
  return good;
}

async function checkedRecordings(creator: CreatorRow): Promise<Asset[]> {
  const voice = voiceVerifier();
  if (!voice.real) throw new BuildError("provider_missing", "speaker check");
  const live = (await accepted(creator.id, "voice_live_phrase")).at(-1);
  // The stand-in never listened: the live phrase must be said again.
  if (!live || live.checked_by !== voice.name) throw new BuildError("live_phrase_again");
  const reference = await downloadBytes(BUCKET_ASSETS, live.storage_path);
  if (!reference) throw new BuildError("live_phrase_again");
  const good: Asset[] = [];
  for (const s of await accepted(creator.id, "voice_sample")) {
    if (s.checked_by !== voice.name) {
      const bytes = await downloadBytes(BUCKET_ASSETS, s.storage_path);
      const score = bytes ? await voice.speakerSimilarity(reference, bytes) : 0;
      if (score < SPEAKER_MATCH_THRESHOLD) { await reject(s, "not_same_speaker"); continue; }
      ok(await supabaseAdmin().from("creator_assets").update({ checked_by: voice.name, speaker_match_score: score }).eq("id", s.id));
    }
    good.push(s);
  }
  return good;
}

/** Follows trainings at the provider, and closes builds that died with the server. */
export async function syncBuilds(creatorId?: string): Promise<void> {
  const db = supabaseAdmin();
  let q = db.from("identity_builds").select("id, creator_id, system, provider_ref, started_at").eq("status", "processing");
  if (creatorId) q = q.eq("creator_id", creatorId);
  for (const b of ok(await q.limit(50)) ?? []) {
    if (b.system === "appearance" && b.provider_ref) {
      try {
        const t = await appearanceTraining(b.provider_ref);
        if (t.state === "failed") await fail(b.id, `provider_failed: ${t.error}`);
        if (t.state === "done") await finish(b.id, b.provider_ref, { lora_url: t.loraUrl, trigger: triggerWord(b.creator_id) }, t.loraUrl);
      } catch (e) {
        console.error("could not follow a training:", e instanceof Error ? e.message : e);
      }
    } else if (Date.now() - Date.parse(b.started_at) > STUCK_AFTER_MS) await fail(b.id, "interrupted");
  }
}

// ---------- removing ----------
/** Deletes what must go at the providers and in storage. Failures stay on the list and are tried again. */
export async function workOffRemovals(): Promise<void> {
  const db = supabaseAdmin();
  for (const r of ok(await db.from("pending_removals").select("id, provider, ref, attempts").is("done_at", null).order("attempts").order("id").limit(100)) ?? []) {
    try {
      if (r.provider.startsWith("storage:")) {
        const { error } = await db.storage.from(r.provider.slice(8)).remove([r.ref]);
        if (error) throw error;
      } else if (r.provider === VOICE_PROVIDER) await deleteVoice(r.ref);
      else if (r.provider === IMAGE_PROVIDER) await deleteAppearance(r.ref);
      else if (r.provider === `${IMAGE_PROVIDER}:request`) await discardTraining(r.ref);
      else throw new Error(`nobody knows how to remove "${r.provider}"`);
      await db.from("pending_removals").update({ done_at: new Date().toISOString(), last_error: null }).eq("id", r.id);
    } catch (e) {
      await db.from("pending_removals").update({ attempts: r.attempts + 1, last_error: String(e instanceof Error ? e.message : e).slice(0, 300) }).eq("id", r.id);
    }
  }
}
