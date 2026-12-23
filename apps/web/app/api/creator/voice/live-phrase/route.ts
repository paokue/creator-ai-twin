import { LIVE_PHRASE_TTL_MINUTES, generateLivePhrase, isLocale } from "@twinme/shared";
import { apiError, requireUser } from "@/lib/api";
import { hasConsent, requireCreator } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** GET /api/creator/voice/live-phrase?locale=ko — a fresh random phrase to read aloud (spec 8.2). */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const c = await requireCreator(auth.user.id, { verified: true });
  if ("error" in c) return c.error;
  if (!(await hasConsent(auth.user.id, "voice_clone"))) return apiError(403, "consent_required", "Voice consent is required");

  const param = new URL(req.url).searchParams.get("locale");
  const locale = isLocale(param) ? param : "en";
  const phrase = generateLivePhrase(locale);
  const expiresAt = new Date(Date.now() + LIVE_PHRASE_TTL_MINUTES * 60_000).toISOString();

  const { data, error } = await supabaseAdmin()
    .from("voice_phrase_challenges")
    .insert({ creator_id: c.creator.id, phrase, locale, expires_at: expiresAt })
    .select("id")
    .single();
  if (error || !data) return apiError(500, "phrase_failed", "Could not create a phrase");
  return Response.json({ challengeId: data.id, phrase, expiresAt });
}
