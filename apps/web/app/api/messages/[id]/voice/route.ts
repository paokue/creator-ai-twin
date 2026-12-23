import { BuildError } from "@twinme/ai";
import { apiError, requireUser } from "@/lib/api";
import { makeVoice } from "@/lib/media";

export const maxDuration = 60;
const STATUS: Record<string, number> = { daily_limit: 429, busy: 409, not_found: 404, voice_unavailable: 409, unavailable: 409, nothing_to_say: 422 };

/** POST /api/messages/:id/voice — hear a message of the creator's AI in the creator's own cloned voice. */
export async function POST(req: Request, ctx: RouteContext<"/api/messages/[id]/voice">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  try {
    return Response.json(await makeVoice(auth.user.id, (await ctx.params).id));
  } catch (e) {
    console.error("voice failed:", e instanceof Error ? e.message : e);
    const code = e instanceof BuildError && e.code in STATUS ? e.code : "failed";
    return apiError(STATUS[code] ?? 502, code, "The recording could not be made");
  }
}
