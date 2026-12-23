import { Inngest } from "inngest";

export const inngest = new Inngest({ id: "twinme" });

/** Smoke-test function so the Inngest dev server has something to register. Real jobs land per phase. */
export const ping = inngest.createFunction({ id: "ping" }, { event: "app/ping" }, async ({ event }) => {
  return { pong: event.data ?? null };
});

export const functions = [ping];
