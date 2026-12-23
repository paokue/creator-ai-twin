import { apiError, requireUser } from "@/lib/api";
import { BUCKET_ASSETS, removeObjects, requireCreator } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** DELETE /api/creator/assets/:id — the creator removes one of their own photos or recordings. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/creator/assets/[id]">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  const { id } = await ctx.params;

  const admin = supabaseAdmin();
  const { data: asset } = await admin
    .from("creator_assets")
    .select("id, storage_path")
    .eq("id", id)
    .eq("creator_id", c.creator.id)
    .maybeSingle();
  if (!asset) return apiError(404, "not_found", "Not found");

  await removeObjects(BUCKET_ASSETS, [asset.storage_path]);
  await admin.from("creator_assets").delete().eq("id", asset.id);
  return Response.json({ ok: true });
}
