import { z } from "zod";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";

const PER_DAY = 10;
/** Requests about the person's own data (spec 12.7). The team carries them out; one open request of each kind is enough. */
const DATA_REQUESTS = ["data_export", "account_deletion"] as const;
const OPEN = ["open", "reviewing"];

const ReportInput = z.discriminatedUnion("reason", [
  z.object({
    reason: z.enum(["support_question", "support_payment", "support_technical", "inappropriate", "impersonation"]),
    details: z.string().trim().min(5).max(2000),
  }),
  z.object({ reason: z.enum(DATA_REQUESTS) }),
]);

/** GET /api/reports — which data requests of the signed-in person are still open. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const { data, error } = await supabaseAdmin().from("reports").select("reason").eq("reporter_id", auth.user.id).in("reason", [...DATA_REQUESTS]).in("status", OPEN);
  if (error) return apiError(500, "server_error", "Could not load your requests");
  return Response.json({ open: [...new Set(data.map((r) => r.reason))] });
}

/** POST /api/reports — a message, report or data request to the TwinMe team. It lands in the admin console's Reports. */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, ReportInput);
  if ("error" in body) return body.error;
  const { reason } = body.data;
  const db = supabaseAdmin();
  const mine = () => db.from("reports").select("id", { count: "exact", head: true }).eq("reporter_id", auth.user.id);

  if (!("details" in body.data)) {
    // Never held back by the daily limit: people can always ask for their data or leave.
    const { count, error } = await mine().eq("reason", reason).in("status", OPEN);
    if (error) return apiError(500, "server_error", "Could not send this");
    if (count) return Response.json({ ok: true });
  } else {
    const { count, error } = await mine().gt("created_at", new Date(Date.now() - 86_400_000).toISOString());
    if (error) return apiError(500, "server_error", "Could not send this");
    if ((count ?? 0) >= PER_DAY) return apiError(429, "too_many", "Too many messages today");
  }
  const { error } = await db.from("reports").insert({
    reporter_id: auth.user.id, subject_type: "user", subject_id: auth.user.id, reason, details: "details" in body.data ? body.data.details : null,
  });
  if (error) {
    console.error("report not saved:", error.message);
    return apiError(500, "server_error", "Could not send this");
  }
  return Response.json({ ok: true }, { status: 201 });
}
