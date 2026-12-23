import { AlarmInput } from "@twinme/shared";
import { saveAlarm } from "@/lib/alarms";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Ctx = RouteContext<"/api/alarms/[id]">;

/** PUT /api/alarms/:id — changes a morning call, or turns it on or off. */
export async function PUT(req: Request, ctx: Ctx) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, AlarmInput);
  if ("error" in body) return body.error;
  return saveAlarm(auth.user.id, body.data, { alarmId: (await ctx.params).id });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { data, error } = await supabaseAdmin().rpc("delete_alarm", { p_fan: auth.user.id, p_alarm: (await ctx.params).id });
  if (error) return apiError(500, "server_error", "Could not delete");
  return data ? Response.json({ ok: true }) : apiError(404, "not_found", "No such morning call");
}
