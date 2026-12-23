import "server-only";
import { BuildError, chatContext, compileSystemPrompt, type ModerationResult, speak, speakCallNotice, writeMorningCall } from "@twinme/ai";
import { type CallStep, DISCLOSURE, type Locale, MORNING_CALL_CREDITS } from "@twinme/shared";
import { apiError } from "./api";
import { removeObjects, uploadBytes } from "./creator";
import { chatIdentity, missingKeys } from "./identity";
import { signMedia } from "./media";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Local test mode: no real money, and a creator without a voice yet is shown as text instead of heard. Never in
 * production: there a call needs the creator's own cloned voice, and buying needs a real payment provider.
 */
export const callTestMode = () => process.env.NODE_ENV !== "production";
const voiceReady = () => missingKeys("voice").length === 0;

const STATUS: Record<string, number> = {
  not_found: 404, need_credits: 402, calls_unavailable: 409, too_many_alarms: 409, call_over: 409, no_more_snoozes: 409, fans_only: 403,
  unknown_timezone: 422, daily_spending: 409, monthly_spending: 409,
};
/** The database's own reasons, as API errors. */
export function ruleError(e: { message: string }) {
  if (e.message in STATUS) return apiError(STATUS[e.message]!, e.message, "This isn't possible right now");
  console.error("morning calls:", e.message);
  return apiError(500, "server_error", "Something went wrong");
}

/** Every check is kept (spec 12.4). */
export async function logCheck(type: "user" | "call", id: string, stage: "input" | "output", c: ModerationResult, action: string = c.action) {
  const { error } = await supabaseAdmin().from("moderation_events").insert({ subject_type: type, subject_id: id, stage, provider: c.provider, labels: c.labels, action });
  if (error) throw new Error(error.message);
}

/** Whether this creator can be booked by this fan on this server. */
export async function canCall(fanId: string, creatorId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().rpc("call_blocker", { p_fan: fanId, p_creator: creatorId, p_test: callTestMode() });
  if (error) throw new Error(error.message);
  return data === null && (voiceReady() || callTestMode());
}

type Due = { call_id: string; fan_id: string; creator_id: string; conversation_id: string | null; topic: string | null; lang: string; due_at: string; voice_id: string | null };

/** Writes one call and records it before it rings: the AI notice in a neutral voice, the greeting in the creator's own. */
async function prepare(c: Due): Promise<void> {
  const db = supabaseAdmin();
  const lang = c.lang as Locale;
  const [identity, fan, recent] = await Promise.all([
    chatIdentity(c.creator_id),
    db.from("profiles").select("display_name, timezone").eq("id", c.fan_id).single(),
    c.conversation_id
      ? db.from("messages").select("sender, content").eq("conversation_id", c.conversation_id).eq("kind", "text")
          .or("moderation_status.is.null,moderation_status.neq.blocked").order("created_at", { ascending: false }).limit(16)
      : null,
  ]);
  if (!identity) throw new BuildError("calls_unavailable");
  if (fan.error || recent?.error) throw new Error((fan.error ?? recent!.error)!.message);
  const { data: alarm } = await db.from("calls").select("alarms(timezone)").eq("id", c.call_id).single();
  const timeZone = (alarm as unknown as { alarms: { timezone: string } | null } | null)?.alarms?.timezone ?? fan.data.timezone ?? "";
  const { greeting, check, fallback } = await writeMorningCall({
    compiledSystemPrompt: compileSystemPrompt(identity),
    runtimeContext: chatContext({ name: fan.data.display_name, timeZone, now: new Date(c.due_at) }),
    lines: (recent?.data ?? []).reverse() as Parameters<typeof writeMorningCall>[0]["lines"],
    topic: c.topic, lang,
  });
  if (check) await logCheck("call", c.call_id, "output", check, fallback ? "rewritten" : check.action);
  const intro = DISCLOSURE[lang].spokenCallIntro(identity.name);
  const paths: string[] = [];
  if (c.voice_id && voiceReady()) {
    const audio = await Promise.all([speakCallNotice(identity.name, lang), speak({ voiceId: c.voice_id, text: greeting })]);
    for (const [i, bytes] of audio.entries()) {
      const path = `${c.fan_id}/calls/${c.call_id}-${i}.mp3`;
      await uploadBytes("generated-media", path, bytes, "audio/mpeg");
      paths.push(path);
    }
  }
  const { data, error } = await db.rpc("save_call_content", {
    p_call: c.call_id, p_intro: intro, p_greeting: greeting, p_intro_path: (paths[0] ?? null) as string, p_greeting_path: (paths[1] ?? null) as string, p_test: callTestMode(),
  });
  if (error || data !== true) {
    if (paths.length) await removeObjects("generated-media", paths);
    if (error) throw new Error(error.message);
  }
}

let busy = false;
/** Runs every few seconds: prepares what is due in three minutes, rings what is due now. Safe on several servers at once. */
export async function morningCallTick(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const db = supabaseAdmin();
    const { error } = await db.rpc("advance_calls");
    if (error) throw new Error(error.message);
    const due = await db.rpc("claim_due_calls", { p_cost: MORNING_CALL_CREDITS, p_test: callTestMode() });
    if (due.error) throw new Error(due.error.message);
    // Not awaited: writing one call must not delay the ringing of another. One that fails is closed and never charged.
    for (const c of due.data as Due[]) {
      void prepare(c).catch(async (e) => {
        console.error("morning call failed:", e instanceof Error ? e.message : e);
        await db.from("calls").update({ status: "failed", error: e instanceof BuildError ? e.code : "not_ready" }).eq("id", c.call_id).eq("status", "scheduled");
      });
    }
  } catch (e) {
    console.error("morning calls stopped for a moment:", e instanceof Error ? e.message : e);
  } finally {
    busy = false;
  }
}

/** One step of an answered call. The words follow the database's decision: never the greeting before the AI notice was played. */
export async function callStep(fanId: string, callId: string, step: "intro" | "heard" | "snooze" | "decline" | "end"): Promise<{ data: CallStep } | { error: { message: string } }> {
  const db = supabaseAdmin();
  const r = await db.rpc("call_step", { p_fan: fanId, p_call: callId, p_step: step, p_cost: MORNING_CALL_CREDITS, p_test: callTestMode() });
  if (r.error) return { error: r.error };
  const state = r.data as string;
  if (state === "failed") return { error: { message: "calls_unavailable" } };
  if (step !== "intro" && step !== "heard") return { data: { state } };
  const { data: x, error } = await db.from("call_content")
    .select("intro, greeting, i:generated_media!call_content_intro_media_fkey(storage_path), g:generated_media!call_content_greeting_media_fkey(storage_path)").eq("call_id", callId).single();
  if (error) return { error };
  const media = (step === "intro" ? x.i : x.g) as unknown as { storage_path: string | null } | null;
  return { data: { state, text: step === "intro" ? x.intro : x.greeting, url: media?.storage_path ? await signMedia(media.storage_path) : null } };
}
