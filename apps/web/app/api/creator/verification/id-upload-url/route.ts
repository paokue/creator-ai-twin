import { IdUploadUrlInput } from "@twinme/shared";
import { parseBody, requireUser } from "@/lib/api";
import { BUCKET_VERIFICATION, extFor, requireCreator, signedUpload } from "@/lib/creator";

/**
 * POST /api/creator/verification/id-upload-url — one-time upload slot for a document to go public with: the ID, or the
 * signed authorization. A person checks both; the raw ID image is deleted right after the decision (spec 12.7).
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, IdUploadUrlInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;

  const path = `${c.creator.id}/${body.data.document}/${crypto.randomUUID()}.${extFor(body.data.contentType)}`;
  return Response.json({ bucket: BUCKET_VERIFICATION, ...(await signedUpload(BUCKET_VERIFICATION, path)) });
}
