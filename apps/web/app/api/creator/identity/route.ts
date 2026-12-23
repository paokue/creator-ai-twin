import { IdentityProfileInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { identityState } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** GET /api/creator/identity — the creator's own digital identity: permissions, materials and what was really built. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  return Response.json(await identityState(c.creator));
}

/** PATCH — stage name, category, languages and topics. */
export async function PATCH(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, IdentityProfileInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  const { professionalName, category, languages, approvedTopics, topicsToAvoid } = body.data;
  const db = supabaseAdmin();
  // undefined fields are left as they are.
  const results = await Promise.all([
    professionalName || category ? db.from("creators").update({ professional_name: professionalName, category }).eq("id", c.creator.id) : null,
    languages || approvedTopics || topicsToAvoid ? db.from("twins").update({ languages, approved_topics: approvedTopics, topics_to_avoid: topicsToAvoid }).eq("creator_id", c.creator.id) : null,
  ]);
  const error = results.find((r) => r?.error)?.error;
  if (error) return apiError(500, "update_failed", error.message);
  return Response.json(await identityState(c.creator));
}
