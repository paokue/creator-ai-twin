import { CallStepInput } from "@twinme/shared";
import { parseBody, requireUser } from "@/lib/api";
import { callStep, ruleError } from "@/lib/morning";

/** POST /api/calls/:id — answer (intro, then heard), snooze, decline or end a morning call. */
export async function POST(req: Request, ctx: RouteContext<"/api/calls/[id]">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, CallStepInput);
  if ("error" in body) return body.error;
  const r = await callStep(auth.user.id, (await ctx.params).id, body.data.step);
  return "error" in r ? ruleError(r.error) : Response.json(r.data);
}
