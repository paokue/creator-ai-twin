import { apiError, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** DELETE /api/me/photos/:id — gone for good, file included. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/me/photos/[id]">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const db = supabaseAdmin();
  const { data } = await db.from("fan_uploads").select("id, storage_path").eq("id", (await ctx.params).id).eq("fan_id", auth.user.id).maybeSingle();
  if (!data) return apiError(404, "not_found", "Photo not found");
  const removed = await db.storage.from("fan-uploads").remove([data.storage_path]);
  if (removed.error) return apiError(500, "server_error", "Could not delete the photo");
  await db.from("fan_uploads").delete().eq("id", data.id);
  return Response.json({ ok: true });
}
