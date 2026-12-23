import { ConsentInput } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { after } from "next/server";
import { workOffRemovals } from "@/lib/identity";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** POST /api/me/consents — versioned consent with timestamp, IP and user agent (spec 3.1, 12.7). */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, ConsentInput);
  if ("error" in body) return body.error;

  // A fan's face is stored together with their yes: POST /api/me/selfie. Saying no works here.
  if (body.data.type === "fan_likeness" && body.data.granted) return apiError(422, "validation_failed", "Send a selfie instead");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const { error } = await supabaseAdmin().from("consents").insert({
    profile_id: auth.user.id, // from the verified token, never from the body
    consent_type: body.data.type,
    consent_version: body.data.version,
    granted: body.data.granted,
    ip,
    user_agent: req.headers.get("user-agent"),
  });
  if (error) return apiError(500, "consent_failed", error.message);
  // Taking a permission back stops the creator's AI in the database at once; what providers hold is deleted right after.
  if (!body.data.granted) after(workOffRemovals);
  return Response.json({ ok: true }, { status: 201 });
}
