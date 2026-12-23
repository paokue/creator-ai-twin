import "server-only";
import { checkProfilePicture } from "@twinme/ai";
import { z } from "zod";
import { apiError } from "./api";
import { supabaseAdmin } from "./supabase/admin";

/** A picture from the fan's phone, base64. Kept here (not in the shared package) so the API never waits on the app's code. */
export const PictureInput = z.object({
  image: z.string().min(100).max(8_000_000),
  type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  width: z.int().positive().max(10_000).optional(),
  height: z.int().positive().max(10_000).optional(),
});
export type PictureInput = z.infer<typeof PictureInput>;

/** The file really is the kind of picture it says it is (JPEG, PNG or WebP), whatever the classifier thinks. */
function isImage(b: Uint8Array, type: PictureInput["type"]): boolean {
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (type === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  return String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
}

/**
 * Every picture a fan adds is checked before it is stored, and the result is kept (spec 12.4).
 * Returns the bytes when it may be used, or the API error to send.
 */
export async function checkedPicture(fanId: string, input: PictureInput): Promise<{ bytes: Uint8Array } | { error: Response }> {
  const bytes = Uint8Array.from(Buffer.from(input.image, "base64"));
  if (bytes.length > 5_000_000) return { error: apiError(413, "too_large", "Please choose a smaller photo") };
  if (!isImage(bytes, input.type)) return { error: apiError(422, "not_an_image", "This file isn't a photo") };
  let check;
  try {
    check = await checkProfilePicture(bytes, input.type);
  } catch (e) {
    console.error("picture check failed:", e instanceof Error ? e.message : e);
    return { error: apiError(503, "check_unavailable", "The photo could not be checked right now") };
  }
  const { error } = await supabaseAdmin().from("moderation_events")
    .insert({ subject_type: "user", subject_id: fanId, stage: "image_result", provider: check.provider, labels: check.labels, action: check.action });
  if (error) return { error: apiError(500, "server_error", "Could not save the photo") };
  if (check.action !== "allowed") return { error: apiError(422, "picture_refused", "This photo can't be used") };
  return { bytes };
}
