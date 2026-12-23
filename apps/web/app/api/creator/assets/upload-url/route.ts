import { AssetUploadUrlInput, MAX_TRAINING_PHOTOS } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { BUCKET_ASSETS, extFor, hasConsent, requireCreator, safeName, signedUpload } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/creator/assets/upload-url — upload slot for a likeness photo or voice recording.
 * Only verified creators who granted the matching consent can upload (spec 12.2, 12.7).
 * Nothing is "accepted" until /finalize has matched it against the verified identity.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, AssetUploadUrlInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;
  const { kind, contentType, fileName, challengeId } = body.data;

  for (const consent of [kind === "photo" ? "likeness_clone" : "voice_clone", "training_storage"]) {
    if (!(await hasConsent(auth.user.id, consent))) return apiError(403, "consent_required", `Consent "${consent}" is required`);
  }

  const admin = supabaseAdmin();
  if (kind === "photo") {
    const { count } = await admin
      .from("creator_assets")
      .select("id", { count: "exact", head: true })
      .eq("creator_id", c.creator.id)
      .eq("kind", "photo")
      .neq("status", "rejected");
    if ((count ?? 0) >= MAX_TRAINING_PHOTOS) return apiError(409, "photo_limit", `Up to ${MAX_TRAINING_PHOTOS} photos`);
  }
  if (kind === "voice_live_phrase") {
    const { data: ch } = await admin
      .from("voice_phrase_challenges")
      .select("id")
      .eq("id", challengeId!)
      .eq("creator_id", c.creator.id)
      .is("used_at", null)
      .maybeSingle();
    if (!ch) return apiError(400, "bad_challenge", "Get a new phrase and try again");
  }
  if (kind === "voice_sample") {
    const { data: live } = await admin
      .from("creator_assets")
      .select("id")
      .eq("creator_id", c.creator.id)
      .eq("kind", "voice_live_phrase")
      .eq("status", "accepted")
      .limit(1)
      .maybeSingle();
    if (!live) return apiError(409, "live_phrase_first", "Record the live phrase first");
  }

  const path = `${c.creator.id}/${kind}/${crypto.randomUUID()}${safeName(fileName)}.${extFor(contentType)}`;
  const { data: asset, error } = await admin
    .from("creator_assets")
    .insert({
      creator_id: c.creator.id,
      kind,
      storage_path: path,
      content_type: contentType,
      challenge_id: kind === "voice_live_phrase" ? challengeId : null,
    })
    .select("id")
    .single();
  if (error || !asset) return apiError(400, "asset_failed", error?.message ?? "Could not create upload");

  return Response.json({ assetId: asset.id, bucket: BUCKET_ASSETS, ...(await signedUpload(BUCKET_ASSETS, path)) });
}
