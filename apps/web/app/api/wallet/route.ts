import { MONTHLY_SPENDING_MAX, MORNING_CALL_CREDITS, SpendingLimitInput, type Wallet } from "@twinme/shared";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { callTestMode } from "@/lib/morning";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** GET /api/wallet — credits, packs, the last entries and the fan's monthly limit. */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const db = supabaseAdmin(), fan = auth.user.id;
  const [balance, packs, history, limit] = await Promise.all([
    db.rpc("credit_balance", { p_fan: fan }),
    db.from("products").select("id, credits, price_minor, currency").eq("kind", "credit_pack").eq("is_active", true).is("creator_id", null).order("price_minor"),
    db.from("credit_ledger").select("id, delta, reason, created_at").eq("fan_id", fan).order("created_at", { ascending: false }).limit(50),
    db.from("spending_limits").select("monthly_minor").eq("fan_id", fan).maybeSingle(),
  ]);
  const error = balance.error ?? packs.error ?? history.error ?? limit.error;
  if (error) return apiError(500, "server_error", "Could not load credits");
  const wallet: Wallet = {
    balance: balance.data!, cost: MORNING_CALL_CREDITS, test: callTestMode(), canBuy: callTestMode(), monthlyLimit: limit.data?.monthly_minor ?? MONTHLY_SPENDING_MAX,
    packs: packs.data!.map((p) => ({ id: p.id, credits: p.credits ?? 0, price: p.price_minor, currency: p.currency })),
    history: history.data!.map((h) => ({ id: h.id, delta: h.delta, reason: h.reason, at: h.created_at! })),
  };
  return Response.json(wallet);
}

/** PUT — the fan's own monthly spending limit. */
export async function PUT(req: Request) {
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, SpendingLimitInput);
  if ("error" in body) return body.error;
  const { error } = await supabaseAdmin().from("spending_limits").upsert({ fan_id: auth.user.id, monthly_minor: body.data.monthly, updated_at: new Date().toISOString() });
  return error ? apiError(500, "server_error", "Could not save") : Response.json({ ok: true });
}
