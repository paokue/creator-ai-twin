import { chatContext, compileSystemPrompt, isDelivered, moderateText, writeTwinReply } from "@twinme/ai";
import { TryChatInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { requireCreator } from "@/lib/creator";
import { chatIdentity } from "@/lib/identity";

export const maxDuration = 60;

/** POST /api/creator/identity/try — the creator talks to their own AI before anyone else can. Nothing is saved. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, TryChatInput);
  if ("error" in body) return body.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;
  const { lines, lang } = body.data;
  const last = lines.at(-1)!;
  if (last.sender !== "fan") return apiError(422, "validation_failed", "Say something first");
  const identity = await chatIdentity(c.creator.id);
  if (!identity) return apiError(409, "personality_first", "Build your personality first");
  try {
    const check = await moderateText("input", last.content);
    if (check.crisis || !isDelivered(check)) return apiError(422, "message_blocked", "This message goes against the safety rules");
    const reply = await writeTwinReply({ compiledSystemPrompt: compileSystemPrompt(identity), runtimeContext: chatContext({ name: "", timeZone: "" }), lines, lang });
    return Response.json({ parts: reply.parts });
  } catch (e) {
    console.error("try chat failed:", e instanceof Error ? e.message : e);
    return apiError(503, "unavailable", "No answer right now");
  }
}
