import { createHash } from "node:crypto";
import { NOTICE_VOICE, SAMPLE_VOICE, speakCallNotice, speakSample } from "@twinme/ai";
import { type CallStep, DISCLOSURE, dictionaries, fmt, SUPPORTED_LOCALES } from "@twinme/shared";
import { z } from "zod";
import { apiError, parseBody, requireUser } from "@/lib/api";
import { uploadBytes } from "@/lib/creator";
import { signMedia } from "@/lib/media";
import { callTestMode } from "@/lib/morning";
import { supabaseAdmin } from "@/lib/supabase/admin";

const Input = z.object({ creatorId: z.guid(), step: z.enum(["intro", "heard"]), lang: z.enum(SUPPORTED_LOCALES) });

/**
 * POST /api/calls/sample — sound for the app's "Preview call" (owner's decision, 2026-12-23). Development only: the real
 * AI notice, then a fixed greeting in a ready-made voice that the app labels as not the creator's. Real calls never come through here.
 */
export async function POST(req: Request) {
  if (!callTestMode()) return apiError(404, "not_found", "Not available");
  const auth = await requireUser(req);
  if ("error" in auth) return auth.error;
  const body = await parseBody(req, Input);
  if ("error" in body) return body.error;
  const { creatorId, step, lang } = body.data;
  const { data: k } = await supabaseAdmin().from("public_creators").select("display_name").eq("creator_id", creatorId).maybeSingle();
  if (!k) return apiError(404, "not_found", "No such creator");
  const name = k.display_name ?? "";
  const text = step === "intro" ? DISCLOSURE[lang].spokenCallIntro(name) : fmt(dictionaries[lang].calls.sample, { name });
  // Made once, then replayed.
  const path = `samples/${createHash("sha256").update(`${step === "intro" ? NOTICE_VOICE : SAMPLE_VOICE}|${text}`).digest("hex")}.mp3`;
  let url = await signMedia(path);
  if (!url) {
    try {
      await uploadBytes("generated-media", path, await (step === "intro" ? speakCallNotice(name, lang) : speakSample(text)), "audio/mpeg");
      url = await signMedia(path);
    } catch (e) {
      console.error("sample voice failed:", e instanceof Error ? e.message : e);
    }
  }
  return Response.json({ state: step === "intro" ? "ringing" : "in_progress", text, url } satisfies CallStep);
}
