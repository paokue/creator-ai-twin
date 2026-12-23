import { CreatorApplyInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { recordAcceptedTerms } from "@/lib/accepted-terms";
import { getCreator } from "@/lib/creator";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** POST /api/creator/apply — create the creator profile and an empty draft twin (spec 8.2). */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, CreatorApplyInput);
  if ("error" in body) return body.error;

  if (await getCreator(auth.user.id)) return apiError(409, "already_creator", "You already have a creator profile");

  const admin = supabaseAdmin();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, date_of_birth, is_suspended")
    .eq("id", auth.user.id)
    .single();
  if (!profile?.date_of_birth) return apiError(403, "needs_profile", "Complete your profile first");
  if (profile.is_suspended) return apiError(403, "suspended", "This account is suspended");
  // Fan and creator accounts are separate: only accounts created as creators can apply.
  if (profile.role !== "creator") return apiError(403, "fan_account", "Fan accounts cannot become creators");

  await recordAcceptedTerms(req, auth.user);

  const { data: taken } = await admin.from("creators").select("id").eq("handle", body.data.handle).maybeSingle();
  if (taken) return apiError(409, "handle_taken", "That handle is already taken");

  const { data: creator, error } = await admin
    .from("creators")
    .insert({ profile_id: auth.user.id, handle: body.data.handle, bio: body.data.bio ?? null })
    .select("id, handle, verification_status")
    .single();
  if (error || !creator) return apiError(400, "apply_failed", error?.message ?? "Could not create creator");

  await admin.from("twins").insert({ creator_id: creator.id });
  await admin.from("audit_log").insert({ actor_id: auth.user.id, action: "creator.apply", target_type: "creator", target_id: creator.id });

  return Response.json({ creator }, { status: 201 });
}
