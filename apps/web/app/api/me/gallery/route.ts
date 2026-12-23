import { apiError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** GET /api/me/gallery — the fan's own AI photos, newest first, with links that work for an hour. Also those still being made. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const db = supabaseAdmin();
  const [{ data, error }, selfie] = await Promise.all([db.from("generated_media").select("id, storage_path, status, created_at, twins!inner(creator_id)")
    .eq("fan_id", auth.user.id).eq("kind", "image").order("created_at", { ascending: false }).limit(200),
    db.from("fan_selfies").select("fan_id").eq("fan_id", auth.user.id).maybeSingle()]);
  if (error) return apiError(500, "server_error", "Could not load photos");
  const paths = data.flatMap((m) => (m.status === "ready" ? m.storage_path! : []));
  const { data: signed } = paths.length ? await db.storage.from("generated-media").createSignedUrls(paths, 3600) : { data: [] };
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return Response.json({ hasSelfie: Boolean(selfie.data), photos: data.map((m) => ({ id: m.id, status: m.status, creatorId: (m.twins as unknown as { creator_id: string }).creator_id, at: m.created_at, url: urls.get(m.storage_path) ?? null })) });
}
