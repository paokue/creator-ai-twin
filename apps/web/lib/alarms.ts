import "server-only";
import { crisisReply, moderateText } from "@twinme/ai";
import { type Alarm, type AlarmInput, type AlarmList, MORNING_CALL_CREDITS } from "@twinme/shared";
import { apiError } from "./api";
import { callTestMode, canCall, logCheck, ruleError } from "./morning";
import { supabaseAdmin } from "./supabase/admin";

export async function listAlarms(fanId: string, creatorId?: string): Promise<AlarmList> {
  const db = supabaseAdmin();
  const [rows, balance, available] = await Promise.all([
    db.from("alarms").select("id, local_time, timezone, days_of_week, topic, is_active, next_fire_at, fan_creator_relationships!inner(fan_id, creator_id)")
      .eq("fan_creator_relationships.fan_id", fanId).order("local_time"),
    db.rpc("credit_balance", { p_fan: fanId }),
    creatorId ? canCall(fanId, creatorId) : undefined,
  ]);
  if (rows.error || balance.error) throw new Error((rows.error ?? balance.error)!.message);
  const creatorOf = (r: { fan_creator_relationships: unknown }) => (r.fan_creator_relationships as { creator_id: string }).creator_id;
  const ids = [...new Set(rows.data.map(creatorOf))];
  const who = ids.length ? await db.from("public_creators").select("creator_id, display_name, avatar_url").in("creator_id", ids) : { data: [] };
  const alarms = rows.data.map((r): Alarm => {
    const k = who.data?.find((x) => x.creator_id === creatorOf(r));
    return {
      id: r.id, creatorId: creatorOf(r), creatorName: k?.display_name ?? "", avatarUrl: k?.avatar_url ?? null, time: r.local_time.slice(0, 5), timezone: r.timezone,
      days: r.days_of_week, topic: r.topic, active: Boolean(r.is_active), nextAt: r.next_fire_at,
    };
  });
  return { alarms, balance: balance.data, cost: MORNING_CALL_CREDITS, test: callTestMode(), available };
}

/** Creates or changes a morning call. The fan's note becomes part of what the AI reads, so it is checked like a message. */
export async function saveAlarm(fanId: string, input: AlarmInput, where: { creatorId: string } | { alarmId: string }) {
  const topic = input.topic || null;
  if (topic) {
    let check;
    try {
      check = await moderateText("input", topic);
      await logCheck("user", fanId, "input", check);
    } catch (e) {
      console.error("topic check failed:", e instanceof Error ? e.message : e);
      return apiError(503, "check_unavailable", "The note could not be checked");
    }
    // A cry for help gets help at once, and our team sees it.
    if (check.crisis) return apiError(422, "crisis", crisisReply(input.lang, input.timezone));
    if (check.action !== "allowed") return apiError(422, "topic_refused", "This note can't be used");
  }
  const { data, error } = await supabaseAdmin().rpc("save_alarm", {
    p_fan: fanId, p_creator: ("creatorId" in where ? where.creatorId : null) as string, p_alarm: ("alarmId" in where ? where.alarmId : null) as string,
    p_time: input.time, p_tz: input.timezone, p_days: [...input.days].sort(), p_topic: topic as string, p_lang: input.lang, p_active: input.active,
    p_cost: MORNING_CALL_CREDITS, p_test: callTestMode(),
  });
  return error ? ruleError(error) : Response.json({ id: data });
}
