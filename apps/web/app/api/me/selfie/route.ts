import { CONSENT_VERSIONS, SelfieInput, decideSelfie } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { BUCKET_VERIFICATION, downloadBytes, removeObjects, signedUpload } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { faceMatcher, verificationProviders } from "@/lib/verification/providers";

/** GET /api/me/selfie — a one-time slot to upload a selfie just taken in the app. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  return Response.json({ bucket: BUCKET_VERIFICATION, ...(await signedUpload(BUCKET_VERIFICATION, `fans/${auth.user.id}/${crypto.randomUUID()}.jpg`)) });
}

/**
 * POST /api/me/selfie — the fan agrees to use their face for photos together, and sends it. Only used for that; taking
 * the permission back (POST /api/me/consents, fan_likeness) deletes it and every photo it was used in.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, SelfieInput);
  if ("error" in body) return body.error;
  const { path } = body.data;
  if (!path.startsWith(`fans/${auth.user.id}/`) || path.includes("..")) return apiError(422, "validation_failed", "Upload a selfie first");
  // Only a live scan proves that the person in front of the camera is the fan. Until one is connected this throws in production.
  verificationProviders();
  const image = await downloadBytes(BUCKET_VERIFICATION, path);
  if (!image) return apiError(400, "file_missing", "The upload did not finish");
  const refuse = async (code: string) => {
    await removeObjects(BUCKET_VERIFICATION, [path]);
    return apiError(422, code, "This selfie can't be used");
  };
  const faces = faceMatcher(), seen = decideSelfie(await faces.look(image));
  if (seen !== "ok") return refuse(seen);
  const db = supabaseAdmin();
  const { error: consent } = await db.from("consents").insert({
    profile_id: auth.user.id, consent_type: "fan_likeness", consent_version: CONSENT_VERSIONS.fan_likeness, granted: true,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null, user_agent: req.headers.get("user-agent"),
  });
  const { error } = consent ? { error: consent } : await db.rpc("save_fan_selfie", { p_fan: auth.user.id, p_path: path, p_checked_by: faces.name });
  if (error) {
    console.error("selfie not saved:", error.message);
    await removeObjects(BUCKET_VERIFICATION, [path]);
    return apiError(500, "server_error", "Could not save the selfie");
  }
  return Response.json({ ok: true }, { status: 201 });
}
