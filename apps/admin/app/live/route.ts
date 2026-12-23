import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/admin";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";

const MAX_MS = 10 * 60_000; // then the browser reconnects, which checks the admin again

/**
 * Tells the open console "something new was said" so it can reload. Carries no chat content.
 * Goes through our server because the session cookie is httpOnly: the browser never holds the admin's token.
 */
export async function GET(req: Request) {
  const { db } = await requireAdmin();
  const token = (await db.auth.getSession()).data.session?.access_token;
  if (!token) return new Response(null, { status: 401 });

  const live = createClient(supabaseUrl(), supabaseAnonKey(), { accessToken: async () => token });
  await live.realtime.setAuth(token); // before joining, or the channel is asked for anonymously and refused
  const text = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream({
    start(out) {
      let open = true;
      const say = (s: string) => open && out.enqueue(text.encode(s));
      stop = () => {
        if (!open) return;
        open = false;
        clearInterval(beat);
        clearTimeout(limit);
        void live.removeAllChannels().finally(() => live.realtime.disconnect());
        try { out.close(); } catch { /* the browser already left */ }
      };
      const beat = setInterval(() => say(": still here\n\n"), 20_000);
      const limit = setTimeout(stop, MAX_MS);
      req.signal.addEventListener("abort", stop);
      say("retry: 2000\n\n");
      live.channel("admin-chats", { config: { private: true } })
        .on("broadcast", { event: "message" }, () => say("event: news\ndata: 1\n\n"))
        .subscribe((status, err) => {
          if (status === "SUBSCRIBED") say("event: ready\ndata: 1\n\n");
          else if (status !== "CLOSED") {
            console.error("live chat updates:", status, err?.message);
            stop(); // the browser retries
          }
        });
    },
    cancel: () => stop(),
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
