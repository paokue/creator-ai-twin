import { AgeVerificationInput, CONSENT_VERSIONS, MIN_AGE, ageOn } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/me/age-verification (spec 8.1, 12.5). Completes a profile that has no DOB yet,
 * e.g. after Google sign-in. Under-18 accounts are suspended, not just rejected.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, AgeVerificationInput);
  if ("error" in body) return body.error;

  const admin = supabaseAdmin();
  const { data: profile } = await admin
    .from("profiles")
    .select("date_of_birth")
    .eq("id", auth.user.id)
    .single();
  if (profile?.date_of_birth) return apiError(409, "already_set", "Date of birth is already on file");

  if (ageOn(new Date(body.data.dateOfBirth)) < MIN_AGE) {
    await admin.from("profiles").update({ is_suspended: true }).eq("id", auth.user.id);
    await admin.from("audit_log").insert({
      actor_id: auth.user.id,
      action: "age_gate.under_min_age",
      target_type: "profile",
      target_id: auth.user.id,
    });
    return apiError(403, "under_age", `You must be ${MIN_AGE} or older to use TwinMe.`);
  }

  // Profiles without a DOB are brand new (Google sign-up), so the account type can still be chosen.
  const { error } = await admin
    .from("profiles")
    .update({
      date_of_birth: body.data.dateOfBirth,
      ...(body.data.accountType === "creator" ? { role: "creator" as const } : {}),
    })
    .eq("id", auth.user.id)
    .neq("role", "admin");
  if (error) return apiError(400, "update_failed", error.message);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const ua = req.headers.get("user-agent");
  await admin.from("consents").insert(
    (["fan_terms", "ai_disclosure"] as const).map((type) => ({
      profile_id: auth.user.id,
      consent_type: type,
      consent_version: CONSENT_VERSIONS[type],
      granted: true,
      ip,
      user_agent: ua,
    })),
  );
  return Response.json({ ok: true });
}
