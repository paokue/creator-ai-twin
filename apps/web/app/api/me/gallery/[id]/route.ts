import { apiError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** DELETE /api/me/gallery/:id — the fan removes one of their photos. The file goes; the chat shows "no longer available". */
export async function DELETE(req: Request, ctx: RouteContext<"/api/me/gallery/[id]">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const db = supabaseAdmin();
  const { data } = await db.from("generated_media").select("id, storage_path").eq("id", (await ctx.params).id).eq("fan_id", auth.user.id).eq("kind", "image").maybeSingle();
  if (!data) return apiError(404, "not_found", "Photo not found");
  const { error } = await db.from("generated_media").update({ status: "revoked" }).eq("id", data.id);
  if (error) return apiError(500, "server_error", "Could not delete the photo");
  if (data.storage_path) await db.storage.from("generated-media").remove([data.storage_path]);
  return Response.json({ ok: true });
}
