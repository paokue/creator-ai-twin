import { UpdateMeInput } from "@twinme/shared";
import { after } from "next/server";
import { recordAcceptedTerms } from "@/lib/accepted-terms";
import { apiError, parseBody, requireUser } from "@/lib/api";

/** GET /api/me — current profile and role (spec 8.1). Credit balances arrive in Phase 4. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { data: profile, error } = await auth.supabase
    .from("profiles")
    .select("id, role, display_name, avatar_url, locale, timezone, date_of_birth, age_verified_at, is_suspended")
    .eq("id", auth.user.id)
    .single();
  if (error || !profile) return apiError(404, "profile_not_found", "Profile not found");
  after(() => recordAcceptedTerms(req, auth.user));
  const { date_of_birth, ...rest } = profile;
  // needsProfile: signed in with Google (no DOB yet), so the age check must run first.
  return Response.json({ profile: rest, needsProfile: !date_of_birth });
}

/** PATCH /api/me — display name, timezone, locale. The photo goes through /api/me/avatar, which checks it. RLS + column grants limit what can change. */
export async function PATCH(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, UpdateMeInput);
  if ("error" in body) return body.error;
  const { displayName, timezone, locale } = body.data;
  const { data, error } = await auth.supabase
    .from("profiles")
    .update({ display_name: displayName, timezone, locale })
    .eq("id", auth.user.id)
    .select("id, role, display_name, avatar_url, locale, timezone")
    .single();
  if (error) return apiError(400, "update_failed", error.message);
  return Response.json({ profile: data });
}
