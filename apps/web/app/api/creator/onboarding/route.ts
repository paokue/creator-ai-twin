import { CREATOR_PERMISSIONS, MAX_VERIFICATION_ATTEMPTS, MIN_TRAINING_PHOTOS, VOICE_SCRIPT_MIN_SECONDS } from "@twinme/shared";
import { requireUser } from "@/lib/api";
import { BUCKET_ASSETS, getCreator } from "@/lib/creator";
import { permissionsOf } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Step = "fan_account" | "apply" | "identity" | "review" | "rejected" | "consent" | "photos" | "voice" | "done";

/** GET /api/creator/onboarding — where the creator is in the flow, with everything the wizard shows. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const creator = await getCreator(auth.user.id);
  if (!creator) {
    const { data: profile } = await supabaseAdmin().from("profiles").select("role").eq("id", auth.user.id).single();
    const step: Step = profile?.role === "creator" ? "apply" : "fan_account";
    return Response.json({ step, creator: null });
  }

  const admin = supabaseAdmin();
  const [{ data: attempts }, permissions, { data: assets }, { data: twin }, { count: fans }] = await Promise.all([
    admin
      .from("identity_verifications")
      .select("result, raw_result, created_at")
      .eq("creator_id", creator.id)
      .order("created_at", { ascending: false }),
    permissionsOf(auth.user.id),
    admin
      .from("creator_assets")
      .select("id, kind, status, rejection_reason, face_match_similarity, speaker_match_score, duration_seconds, storage_path, created_at")
      .eq("creator_id", creator.id)
      .in("kind", ["photo", "voice_sample", "voice_live_phrase"])
      .order("created_at", { ascending: true }),
    admin.from("twins").select("status, persona_version").eq("creator_id", creator.id).maybeSingle(),
    // Counts only: creators never see fan chats (spec 12.7).
    admin.from("fan_creator_relationships").select("id", { count: "exact", head: true }).eq("creator_id", creator.id),
  ]);

  const failed = (attempts ?? []).filter(
    (a) => a.result !== "passed" && (!creator.verification_retry_from || a.created_at >= creator.verification_retry_from),
  ).length;
  const lastReason = (attempts?.[0]?.raw_result as { reason?: string } | null)?.reason ?? null;
  const all = assets ?? [];
  const photos = all.filter((a) => a.kind === "photo");
  const acceptedPhotos = photos.filter((p) => p.status === "accepted").length;
  const livePhraseOk = all.some((a) => a.kind === "voice_live_phrase" && a.status === "accepted");
  const scriptSeconds = all
    .filter((a) => a.kind === "voice_sample" && a.status === "accepted")
    .reduce((sum, a) => sum + Number(a.duration_seconds ?? 0), 0);

  // Short-lived previews of the creator's own photos.
  const paths = photos.filter((p) => p.status !== "rejected").map((p) => p.storage_path);
  const { data: signed } = paths.length
    ? await admin.storage.from(BUCKET_ASSETS).createSignedUrls(paths, 60 * 30)
    : { data: [] as { path: string | null; signedUrl: string }[] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  // Every permission is asked once. Photos and voice are optional: only what is allowed is asked for.
  const decided = CREATOR_PERMISSIONS.every((x) => permissions[x].at !== null) && permissions.training_storage.granted;
  const likeness = permissions.likeness_clone.granted, voiceConsent = permissions.voice_clone.granted;
  let step: Step = "done";
  if (creator.verification_status === "in_review") step = "review";
  else if (creator.verification_status === "rejected") step = "rejected";
  else if (creator.verification_status !== "verified") step = "identity";
  else if (!decided) step = "consent";
  else if (likeness && acceptedPhotos < MIN_TRAINING_PHOTOS) step = "photos";
  else if (voiceConsent && (!livePhraseOk || scriptSeconds < VOICE_SCRIPT_MIN_SECONDS)) step = "voice";

  return Response.json({
    step,
    creator: { id: creator.id, handle: creator.handle, verificationStatus: creator.verification_status },
    twin: { status: twin?.status ?? "draft", personaVersion: twin?.persona_version ?? 1 },
    stats: { fans: fans ?? 0 },
    verification: {
      attemptsLeft: Math.max(0, MAX_VERIFICATION_ATTEMPTS - failed),
      lastReason,
    },
    consents: { likeness, voice: voiceConsent, decided },
    permissions: Object.fromEntries(CREATOR_PERMISSIONS.map((x) => [x, permissions[x].granted])),
    photos: photos.map((p) => ({
      id: p.id,
      status: p.status,
      reason: p.rejection_reason,
      url: urlFor.get(p.storage_path) ?? null,
    })),
    voice: {
      livePhraseOk,
      scriptSeconds: Math.round(scriptSeconds),
      samples: all
        .filter((a) => a.kind === "voice_sample")
        .map((a) => ({ id: a.id, status: a.status, reason: a.rejection_reason, seconds: Number(a.duration_seconds ?? 0) })),
    },
  });
}
