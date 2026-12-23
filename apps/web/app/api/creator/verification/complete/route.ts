import { MAX_VERIFICATION_ATTEMPTS, VerificationCompleteInput, decideFaceScan } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { BUCKET_VERIFICATION, downloadBytes, removeObjects, requireCreator, uploadBytes } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { verificationProviders } from "@/lib/verification/providers";

/**
 * POST /api/creator/verification/complete — finish the live face scan (decision 2026-11-27).
 * Passed: the front-facing frame becomes the reference every photo is matched against; the
 * other frames are deleted. The ID-document check happens later, before publishing.
 * Too many failures: manual review (spec 4.1). Under 18: never verified (spec 12.5).
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, VerificationCompleteInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  const { creator } = c;
  if (creator.verification_status === "verified") return apiError(409, "already_verified", "Already verified");
  if (creator.verification_status === "in_review") return apiError(409, "in_review", "Your verification is being reviewed");
  if (creator.verification_status === "rejected") return apiError(403, "rejected", "This account cannot be verified");

  const admin = supabaseAdmin();
  const providers = verificationProviders();
  const { count } = await admin
    .from("identity_verifications")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", creator.id)
    .neq("result", "passed")
    .gte("created_at", creator.verification_retry_from ?? "1970-01-01");
  const failedBefore = count ?? 0;
  if (failedBefore >= MAX_VERIFICATION_ATTEMPTS) return apiError(429, "too_many_attempts", "Too many attempts");

  const [{ data: profile }, scan] = await Promise.all([
    admin.from("profiles").select("date_of_birth").eq("id", auth.user.id).single(),
    providers.liveness.getResult(body.data.sessionId, {
      creatorId: creator.id,
      download: (p) => downloadBytes(BUCKET_VERIFICATION, p),
    }),
  ]);

  const decision = decideFaceScan({
    livenessConfidence: scan.confidence,
    posesCaptured: scan.posesCaptured,
    dateOfBirth: profile?.date_of_birth ?? null,
    failedAttemptsBefore: failedBefore,
  });

  // Keep only the front-facing reference face, and only when verified.
  let referencePath: string | null = null;
  if (decision.result === "passed" && scan.referenceImage) {
    referencePath = `${creator.id}/reference.jpg`;
    await uploadBytes(BUCKET_VERIFICATION, referencePath, scan.referenceImage, "image/jpeg");
  }
  await removeObjects(BUCKET_VERIFICATION, scan.framePaths);

  await admin.from("identity_verifications").insert({
    creator_id: creator.id,
    provider: providers.name,
    liveness_session_id: body.data.sessionId,
    liveness_confidence: scan.confidence,
    result: decision.result,
    raw_result: { reason: decision.reason, method: "face_scan", poses: scan.posesCaptured }, // no images
  });

  const status =
    decision.result === "passed"
      ? "verified"
      : decision.result === "manual_review"
        ? "in_review"
        : decision.reason === "under_age"
          ? "rejected"
          : "pending";
  await admin
    .from("creators")
    .update({
      verification_status: status,
      verified_at: status === "verified" ? new Date().toISOString() : null,
      reference_face_s3_key: referencePath,
    })
    .eq("id", creator.id);
  await admin.from("audit_log").insert({
    actor_id: auth.user.id,
    action: `creator.verification.${decision.result}`,
    target_type: "creator",
    target_id: creator.id,
    metadata: { reason: decision.reason, method: "face_scan" },
  });

  return Response.json({
    result: decision.result,
    reason: decision.reason,
    status,
    attemptsLeft: Math.max(0, MAX_VERIFICATION_ATTEMPTS - failedBefore - (decision.result === "passed" ? 0 : 1)),
  });
}
