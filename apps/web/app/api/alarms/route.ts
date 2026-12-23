import { NewAlarmInput } from "@twinme/shared";
import { z } from "zod";
import { listAlarms, saveAlarm } from "@/lib/alarms";
import { apiError, parseBody, requireUser } from "@/lib/api";

/** GET /api/alarms?creator=<id> — the fan's morning calls and credits, and whether this creator can call them. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const creator = new URL(req.url).searchParams.get("creator");
  if (creator && !z.guid().safeParse(creator).success) return apiError(422, "validation_failed", "Unknown creator");
  return Response.json(await listAlarms(auth.user.id, creator ?? undefined));
}

/** POST /api/alarms — sets a morning call. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, NewAlarmInput);
  if ("error" in body) return body.error;
  const { creatorId, ...input } = body.data;
  return saveAlarm(auth.user.id, input, { creatorId });
}
