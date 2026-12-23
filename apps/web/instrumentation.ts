// Starts the server's background work.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PHASE === "phase-production-build") return;
  const { resumeLostReplies } = await import("./lib/chat-reply");
  // Not awaited: the server shouldn't wait for this to start.
  void resumeLostReplies().catch((e) => console.error("could not resume replies:", e));
  // Trainings that finish and files that must go, also when nobody has the dashboard open. Jobs can take this over later.
  const { supabaseAdmin } = await import("./lib/supabase/admin");
  const { syncBuilds, workOffRemovals } = await import("./lib/identity");
  const tick = () => void Promise.all([syncBuilds(), workOffRemovals(), supabaseAdmin().rpc("fail_lost_media")]).catch((e) => console.error("identity upkeep failed:", e));
  tick();
  setInterval(tick, 60_000).unref();
  // Morning calls ring within seconds of their time.
  const { morningCallTick } = await import("./lib/morning");
  void morningCallTick();
  setInterval(() => void morningCallTick(), 10_000).unref();
}
