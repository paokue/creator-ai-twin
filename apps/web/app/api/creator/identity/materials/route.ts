import { MAX_MATERIAL_CHARS, MaterialInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { identityState } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** POST /api/creator/identity/materials — the creator adds something to learn them from. Always under their own identity. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, MaterialInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;
  const db = supabaseAdmin();
  const { data: had } = await db.from("persona_sources").select("content").eq("creator_id", c.creator.id);
  if ((had ?? []).reduce((n, m) => n + m.content.length, body.data.content.length) > MAX_MATERIAL_CHARS) return apiError(409, "too_much", "That is more than your digital identity can use");
  const { error } = await db.from("persona_sources").insert({ creator_id: c.creator.id, source: body.data.kind, title: body.data.title || null, content: body.data.content });
  if (error) return error.message === "consent_required" ? apiError(403, "consent_required", "Allow storing your materials first") : apiError(500, "save_failed", error.message);
  return Response.json(await identityState(c.creator), { status: 201 });
}
