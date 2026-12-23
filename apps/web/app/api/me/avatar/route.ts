import { decidePhoto } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { BUCKET_VERIFICATION, downloadBytes, requireCreator } from "@/lib/creator";
import { checkedPicture, PictureInput } from "@/lib/pictures";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { faceMatcher } from "@/lib/verification/providers";

const BUCKET = "public";
const pathOf = (url: string | null) => url?.match(/\/object\/public\/public\/(avatars\/.+)$/)?.[1] ?? null;

async function oldPicture(userId: string) {
  const { data } = await supabaseAdmin().from("profiles").select("avatar_url").eq("id", userId).single();
  return pathOf(data?.avatar_url ?? null);
}

/** POST /api/me/avatar — a new profile photo. It is checked first; nothing unchecked is ever shown. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, PictureInput);
  if ("error" in body) return body.error;
  const ok = await checkedPicture(auth.user.id, body.data);
  if ("error" in ok) return ok.error;
  const { bytes } = ok;
  const db = supabaseAdmin();
  const { data: who } = await db.from("profiles").select("role").eq("id", auth.user.id).single();
  const refused = who?.role === "creator" ? await notThisCreator(auth.user.id, bytes) : null;
  if (refused) return refused;
  const before = await oldPicture(auth.user.id);
  const path = `avatars/${auth.user.id}/${crypto.randomUUID()}.${body.data.type.split("/")[1]}`;
  const up = await db.storage.from(BUCKET).upload(path, bytes, { contentType: body.data.type });
  if (up.error) return apiError(500, "server_error", "Could not save the photo");
  const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const { error } = await db.from("profiles").update({ avatar_url: url }).eq("id", auth.user.id);
  if (error) {
    await db.storage.from(BUCKET).remove([path]);
    return apiError(500, "server_error", "Could not save the photo");
  }
  if (before) await db.storage.from(BUCKET).remove([before]);
  return Response.json({ avatarUrl: url });
}

/** A creator's picture is what fans see: only they may be in it, matched to their face scan (spec 12.2). null: it is them. */
async function notThisCreator(userId: string, bytes: Uint8Array): Promise<Response | null> {
  const c = await requireCreator(userId, { verified: true });
  if (!c.creator) return c.error;
  const reference = c.creator.reference_face_s3_key ? await downloadBytes(BUCKET_VERIFICATION, c.creator.reference_face_s3_key) : null;
  if (!reference) return apiError(409, "no_reference", "Scan your face again");
  try {
    const d = decidePhoto(await faceMatcher().compare(reference, bytes));
    return d.status === "accepted" ? null : apiError(422, d.reason, "This photo can't be used");
  } catch (e) {
    console.error("face check failed:", e instanceof Error ? e.message : e);
    return apiError(503, "check_unavailable", "The photo could not be checked right now");
  }
}

/** DELETE — back to the first letter of the name. */
export async function DELETE(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const db = supabaseAdmin();
  const before = await oldPicture(auth.user.id);
  const { error } = await db.from("profiles").update({ avatar_url: null }).eq("id", auth.user.id);
  if (error) return apiError(500, "server_error", "Could not remove the photo");
  if (before) await db.storage.from(BUCKET).remove([before]);
  return Response.json({ ok: true });
}
