import { crisisReply, isDelivered, moderateText, type ModerationResult } from "@twinme/ai";
import { SendMessageInput, pickLocale } from "@twinme/shared";
import { after } from "next/server";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { replyToFan } from "@/lib/chat-reply";
import { supabaseAdmin } from "@/lib/supabase/admin";

const PER_MINUTE = 15;
const PER_DAY = 300;
/** The reply is written after the response, at the pace of someone texting. */
export const maxDuration = 300; // a photo can follow the reply

/**
 * POST /api/conversations/:id/messages — a fan writes in their own chat.
 * The creator's AI then answers on its own (replyToFan), except in a possible crisis: that goes to a person.
 * Nothing is delivered without a safety check: if the check can't run, the message is refused.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const body = await parseBody(req, SendMessageInput);
  if ("error" in body) return body.error;

  // Row security: only the fan's own conversation is found.
  const { data: own } = await auth.supabase.from("conversations").select("id, relationship_id").eq("id", id).maybeSingle();
  if (!own) return apiError(404, "not_found", "Conversation not found");

  const db = supabaseAdmin();
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const sentSince = (since: string) =>
    db.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", own.id).eq("sender", "fan").gt("created_at", since);
  const [profile, relationship, minute, day] = await Promise.all([
    db.from("profiles").select("is_suspended, date_of_birth, locale, timezone").eq("id", auth.user.id).single(),
    db.from("fan_creator_relationships").select("is_blocked").eq("id", own.relationship_id).single(),
    sentSince(ago(60_000)),
    sentSince(ago(86_400_000)),
  ]);
  if (!profile.data || !relationship.data || minute.error || day.error) return apiError(500, "server_error", "Could not load this chat");
  if (profile.data.is_suspended) return apiError(403, "suspended", "This account is suspended");
  if (!profile.data.date_of_birth) return apiError(403, "needs_profile", "Complete your profile first");
  if (relationship.data.is_blocked) return apiError(403, "chat_closed", "This chat is closed");
  if ((minute.count ?? 0) >= PER_MINUTE || (day.count ?? 0) >= PER_DAY) return apiError(429, "too_many", "Too many messages");

  let check: ModerationResult;
  try {
    check = await moderateText("input", body.data.text);
  } catch (e) {
    console.error("moderation unavailable:", e instanceof Error ? e.message : e);
    return apiError(503, "check_unavailable", "Messages can't be checked right now");
  }

  const delivered = isDelivered(check);
  const { data: messageId, error } = await db.rpc("save_fan_message", {
    p_conversation: own.id,
    p_content: body.data.text,
    p_status: !delivered ? "blocked" : check.crisis ? "flagged" : "ok",
    p_action: check.action,
    p_labels: check.labels,
    p_provider: check.provider,
    p_crisis_reply: check.crisis ? crisisReply(body.data.lang ?? pickLocale([profile.data.locale ?? "en"]), profile.data.timezone ?? "") : null,
  });
  if (error) {
    console.error("saving a fan message failed:", error.message);
    return apiError(500, "server_error", "Could not send the message");
  }
  if (!delivered) return apiError(422, "message_blocked", "This message goes against the safety rules");
  if (!check.crisis) after(() => replyToFan(own.id, messageId, body.data.lang));
  return Response.json({ id: messageId }, { status: 201 });
}
