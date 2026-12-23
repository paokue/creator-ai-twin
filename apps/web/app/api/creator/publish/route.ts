import { PublishInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { BUCKET_VERIFICATION, downloadBytes, requireCreator } from "@/lib/creator";
import { identityState } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** POST /api/creator/publish — ask to go public. A person checks the ID, the authorization and the permissions first. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, PublishInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;
  const { data: profile } = await supabaseAdmin().from("creators").select("category, profiles!inner(avatar_url)").eq("id", c.creator.id).single();
  if (!profile?.category) return apiError(409, "profile_first", "Save the public profile first");
  if (!(profile.profiles as unknown as { avatar_url: string | null }).avatar_url) return apiError(409, "photo_first", "Add a profile picture first");
  const { legalName, idDocumentPath, authorizationPath } = body.data;
  if (!idDocumentPath.startsWith(`${c.creator.id}/id/`) || !authorizationPath.startsWith(`${c.creator.id}/authorization/`)) return apiError(422, "validation_failed", "Upload both documents first");
  const files = await Promise.all([idDocumentPath, authorizationPath].map((p) => downloadBytes(BUCKET_VERIFICATION, p)));
  if (files.some((f) => !f)) return apiError(400, "file_missing", "The upload did not finish");
  const { error } = await supabaseAdmin().rpc("request_publish", { p_creator: c.creator.id, p_legal_name: legalName, p_id_document: idDocumentPath, p_authorization: authorizationPath });
  if (error) return apiError(409, error.code === "23505" ? "already_sent" : error.message, "Could not send");
  return Response.json(await identityState(c.creator), { status: 201 });
}
