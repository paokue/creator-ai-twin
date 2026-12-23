import { apiError, parseBody, requireUser } from "@/lib/api";
import { checkedPicture, PictureInput } from "@/lib/pictures";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BUCKET = "fan-uploads";
const MAX_PHOTOS = 300;

/** GET /api/me/photos — the fan's own album, newest first, with links that work for an hour. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const db = supabaseAdmin();
  const { data, error } = await db.from("fan_uploads").select("id, storage_path, width, height, created_at").eq("fan_id", auth.user.id).order("created_at", { ascending: false }).limit(MAX_PHOTOS);
  if (error) return apiError(500, "server_error", "Could not load photos");
  const { data: signed } = data.length ? await db.storage.from(BUCKET).createSignedUrls(data.map((p) => p.storage_path), 3600) : { data: [] };
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return Response.json({ photos: data.map((p) => ({ id: p.id, at: p.created_at, width: p.width, height: p.height, url: urls.get(p.storage_path) ?? null })), max: MAX_PHOTOS });
}

/** POST — adds one photo after it passed the check. Only for the fan: never shown to creators, never used to make content. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, PictureInput);
  if ("error" in body) return body.error;
  const db = supabaseAdmin();
  const { count } = await db.from("fan_uploads").select("id", { count: "exact", head: true }).eq("fan_id", auth.user.id);
  if ((count ?? 0) >= MAX_PHOTOS) return apiError(409, "album_full", "Your album is full");
  const ok = await checkedPicture(auth.user.id, body.data);
  if ("error" in ok) return ok.error;
  const path = `${auth.user.id}/${crypto.randomUUID()}.${body.data.type.split("/")[1]}`;
  const up = await db.storage.from(BUCKET).upload(path, ok.bytes, { contentType: body.data.type });
  if (up.error) return apiError(500, "server_error", "Could not save the photo");
  const { data, error } = await db.from("fan_uploads").insert({ fan_id: auth.user.id, storage_path: path, width: body.data.width, height: body.data.height }).select("id").single();
  if (error) {
    await db.storage.from(BUCKET).remove([path]);
    return apiError(500, "server_error", "Could not save the photo");
  }
  return Response.json({ id: data.id }, { status: 201 });
}
