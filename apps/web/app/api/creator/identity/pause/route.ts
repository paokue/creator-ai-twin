import { z } from "zod";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { identityState } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** POST /api/creator/identity/pause — the creator takes their AI offline, or back online (spec 12.8). */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, z.object({ paused: z.boolean() }));
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id);
  if ("error" in c) return c.error;
  const { paused } = body.data;
  // The database refuses to go live while anything is missing: identity check, permission, personality, or an admin's hold.
  const { data, error } = await supabaseAdmin().from("twins").update({ status: paused ? "paused" : "live", paused_at: paused ? new Date().toISOString() : null })
    .eq("creator_id", c.creator.id).eq("status", paused ? "live" : "paused").select("id");
  if (error || !data.length) return apiError(409, "not_possible", "That is not possible right now");
  return Response.json(await identityState(c.creator));
}
