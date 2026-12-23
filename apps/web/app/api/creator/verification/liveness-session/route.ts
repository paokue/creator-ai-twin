import { apiError, requireUser } from "@/lib/api";
import { BUCKET_VERIFICATION, requireCreator, signedUpload } from "@/lib/creator";
import { verificationProviders } from "@/lib/verification/providers";

/** POST /api/creator/verification/liveness-session — start a live face scan (spec 8.2). */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  if (c.creator.verification_status === "verified") return apiError(409, "already_verified", "Already verified");
  if (c.creator.verification_status === "in_review") return apiError(409, "in_review", "Your verification is being reviewed");
  if (c.creator.verification_status === "rejected") return apiError(403, "rejected", "This account cannot be verified");

  const session = await verificationProviders().liveness.createSession(c.creator.id);
  // Test mode: one upload slot per pose (center, left, right, up). AWS mode streams instead.
  const uploads = await Promise.all(
    (session.uploads ?? []).map(async (u) => ({ pose: u.pose, ...(await signedUpload(BUCKET_VERIFICATION, u.path)) })),
  );
  return Response.json({ sessionId: session.sessionId, mode: session.mode, bucket: BUCKET_VERIFICATION, uploads });
}
