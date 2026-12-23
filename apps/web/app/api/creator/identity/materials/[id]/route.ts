import { MaterialInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { identityState } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Ctx = RouteContext<"/api/creator/identity/materials/[id]">;

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, MaterialInput.omit({ kind: true }));
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  const { data, error } = await supabaseAdmin().from("persona_sources")
    .update({ title: body.data.title || null, content: body.data.content, updated_at: new Date().toISOString() })
    .eq("id", (await ctx.params).id).eq("creator_id", c.creator.id).select("id");
  if (error || !data.length) return apiError(404, "not_found", "Not found");
  return Response.json(await identityState(c.creator));
}

/** Gone from the next reply on: the AI reads its materials fresh every time. */
export async function DELETE(req: Request, ctx: Ctx) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  const { data, error } = await supabaseAdmin().from("persona_sources").delete().eq("id", (await ctx.params).id).eq("creator_id", c.creator.id).select("id");
  if (error || !data.length) return apiError(404, "not_found", "Not found");
  return Response.json(await identityState(c.creator));
}
