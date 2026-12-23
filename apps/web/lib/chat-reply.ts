import "server-only";
import { chatContext, compileSystemPrompt, noticeMs, pauseMs, typingMs, writeTwinReply, type ChatLine } from "@twinme/ai";
import { type Locale, pickLocale } from "@twinme/shared";
import { chatIdentity } from "./identity";
import { makePhoto, photoOptions } from "./media";
import { supabaseAdmin } from "./supabase/admin";

const HISTORY = 40;
const wait = (ms: number) => new Promise((done) => setTimeout(done, Math.max(0, ms)));

/**
 * The creator's AI answers one fan message, at the pace of someone texting: notice and read it, type, send.
 * The database decides before every step whether this turn still counts (a newer message, the team stepping in or the
 * AI being turned off ends it), so it is safe to run this twice or to lose it halfway.
 */
export async function replyToFan(conversationId: string, messageId: string, lang?: Locale): Promise<void> {
  const db = supabaseAdmin();
  const progress = async (part: number, typing: boolean) => {
    const { data, error } = await db.rpc("ai_turn_progress", { p_conversation: conversationId, p_for: messageId, p_part: part, p_typing: typing });
    if (error) throw new Error(error.message);
    return data === true;
  };
  let part = 0;
  try {
    const [chat, recent] = await Promise.all([
      db.from("conversations")
        .select("fan_creator_relationships!inner(profiles!inner(display_name, timezone, locale), creator_id, fan_id)")
        .eq("id", conversationId).single(),
      db.from("messages").select("id, sender, content, created_at, generated_media!messages_media_id_fkey(situation, status)").eq("conversation_id", conversationId)
        .or("moderation_status.is.null,moderation_status.neq.blocked").order("created_at", { ascending: false }).limit(HISTORY),
    ]);
    if (chat.error || recent.error) throw new Error((chat.error ?? recent.error)!.message);
    const history = recent.data.reverse();
    const asked = history.find((m) => m.id === messageId);
    if (!asked) return;
    const before = history.filter((m) => m.created_at < asked.created_at).at(-1);
    const quietFor = before ? Date.parse(asked.created_at) - Date.parse(before.created_at) : Infinity;

    // The generated types don't know this client; the shape is the select above.
    const r = (chat.data as unknown as { fan_creator_relationships: Relationship }).fan_creator_relationships;
    // Only this creator's own built and permitted identity. Without one nobody answers in their place.
    const identity = await chatIdentity(r.creator_id);
    if (!identity) return;

    await wait(noticeMs(asked.content ?? "", quietFor));
    if (!(await progress(0, false))) return; // the ticks turn to "read"
    await wait(pauseMs());
    if (!(await progress(0, true))) return;
    const started = Date.now();

    const photos = await photoOptions(r.fan_id, r.creator_id);
    const reply = await writeTwinReply({
      compiledSystemPrompt: compileSystemPrompt(identity),
      runtimeContext: chatContext({ name: r.profiles.display_name, timeZone: r.profiles.timezone ?? "" }),
      photos,
      lines: history.map(({ sender, content, generated_media }): ChatLine => {
        // One photo per message; the generated types think it could be several.
        const g = generated_media as unknown as { situation: string | null; status: string } | null;
        return { sender, content, photo: g && sender === "twin" ? { about: g.situation ?? "an everyday photo", arrived: g.status !== "failed" } : undefined };
      }),
      lang: lang ?? pickLocale([r.profiles.locale ?? "en"]),
    });

    for (const text of reply.parts) {
      if (part > 0) await wait(pauseMs());
      // Writing the answer already took part of the typing time.
      await wait(typingMs(text) - (part === 0 ? Date.now() - started : 0));
      const { data: id, error } = await db.rpc("save_ai_message", {
        p_conversation: conversationId, p_for: messageId, p_part: part, p_content: text, p_more: part < reply.parts.length - 1,
        p_action: reply.action, p_labels: reply.labels, p_provider: reply.provider,
        p_tokens_in: part === 0 ? reply.tokensIn : null, p_tokens_out: part === 0 ? reply.tokensOut : null,
      });
      if (error) throw new Error(error.message);
      if (!id) return;
      part++;
    }
    // In the chat as "being made" from here on; if it fails, the chat says so.
    if (reply.photo) await makePhoto(r.fan_id, r.creator_id, reply.photo).catch((e) => console.error("photo failed:", e instanceof Error ? e.message : e));
  } catch (e) {
    // The fan's message is safe in the chat, and after two minutes the console lists it as waiting for a person.
    console.error("AI reply failed:", e instanceof Error ? e.message : e);
    await progress(part, false).catch(() => {});
  }
}

type Relationship = {
  profiles: { display_name: string; timezone: string | null; locale: string | null };
  creator_id: string;
  fan_id: string;
};

/** Answers that were lost because the server stopped while the AI was "typing". Runs once when the server starts. */
export async function resumeLostReplies(): Promise<void> {
  const { data, error } = await supabaseAdmin().rpc("ai_lost_turns");
  if (error) return console.error("could not look for lost replies:", error.message);
  await Promise.all((data as { conversation_id: string; message_id: string }[]).map((x) => replyToFan(x.conversation_id, x.message_id)));
}
