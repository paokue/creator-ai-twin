import { CheckoutInput, DAILY_SPENDING_MAX, MONTHLY_SPENDING_MAX } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { callTestMode, ruleError } from "@/lib/morning";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * POST /api/checkout — buys a credit pack.
 * Only the local test payment exists (no money moves, refused in production). In the app stores credits have to be sold
 * through In-App Purchase / Play Billing (spec 11, RevenueCat): its verified webhook then calls record_purchase, the same
 * as here. Never give credits on the app's word alone.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, CheckoutInput);
  if ("error" in body) return body.error;
  const db = supabaseAdmin();
  if (!callTestMode()) return apiError(503, "payments_unavailable", "Payments aren't connected yet");
  const ok = await db.rpc("check_purchase", { p_fan: auth.user.id, p_product: body.data.productId, p_daily_max: DAILY_SPENDING_MAX, p_monthly_max: MONTHLY_SPENDING_MAX });
  if (ok.error) return ruleError(ok.error);
  const done = await db.rpc("record_purchase", { p_fan: auth.user.id, p_product: body.data.productId, p_provider: "test", p_ref: crypto.randomUUID() });
  return done.error ? ruleError(done.error) : Response.json({ balance: done.data });
}
