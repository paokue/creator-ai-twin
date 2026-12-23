import "server-only";
import { CONSENT_VERSIONS } from "@twinme/shared";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./supabase/admin";

/** Whoever had to confirm their email first ticked the terms before there was a session: record that now, once. */
export async function recordAcceptedTerms(req: Request, user: User) {
  const accepted = user.user_metadata?.accepted as Record<string, unknown> | undefined;
  const db = supabaseAdmin();
  const { data: had, error } = await db.from("consents").select("consent_type").eq("profile_id", user.id).in("consent_type", ["fan_terms", "ai_disclosure"]);
  if (error) return;
  const missing = (["fan_terms", "ai_disclosure"] as const).filter((type) => accepted?.[type] === CONSENT_VERSIONS[type] && !had.some((c) => c.consent_type === type));
  if (!missing.length) return;
  await db.from("consents").insert(missing.map((type) => ({
    profile_id: user.id, consent_type: type, consent_version: CONSENT_VERSIONS[type], granted: true,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null, user_agent: req.headers.get("user-agent"),
  })));
}
