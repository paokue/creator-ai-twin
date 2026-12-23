import "server-only";
import { apiError } from "./api";
import { supabaseAdmin } from "./supabase/admin";

export const BUCKET_VERIFICATION = "verification-private";
export const BUCKET_ASSETS = "creator-assets-private";

export type CreatorRow = {
  id: string;
  profile_id: string;
  handle: string;
  verification_status: "pending" | "in_review" | "verified" | "rejected";
  reference_face_s3_key: string | null;
  /** Failed scans before this no longer count: an admin allowed another try. */
  verification_retry_from: string | null;
};

/** The signed-in user's creator record (service role; the id always comes from the session). */
export async function getCreator(userId: string): Promise<CreatorRow | null> {
  const { data } = await supabaseAdmin()
    .from("creators")
    .select("id, profile_id, handle, verification_status, reference_face_s3_key, verification_retry_from")
    .eq("profile_id", userId)
    .maybeSingle();
  return (data as CreatorRow | null) ?? null;
}

/** Same as getCreator, but returns a ready API error when there is none or it isn't verified. */
export async function requireCreator(userId: string, opts: { verified?: boolean } = {}) {
  const creator = await getCreator(userId);
  if (!creator) return { error: apiError(404, "not_a_creator", "Create your creator profile first") } as const;
  if (opts.verified && creator.verification_status !== "verified") {
    return { error: apiError(403, "not_verified", "Verify your identity first") } as const;
  }
  return { creator } as const;
}

/** True when the latest record for this consent type is a grant. */
export async function hasConsent(profileId: string, type: string): Promise<boolean> {
  const { data } = await supabaseAdmin()
    .from("consents")
    .select("granted")
    .eq("profile_id", profileId)
    .eq("consent_type", type)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return Boolean(data?.granted);
}

export async function downloadBytes(bucket: string, path: string): Promise<Uint8Array | null> {
  const { data, error } = await supabaseAdmin().storage.from(bucket).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

export async function uploadBytes(bucket: string, path: string, bytes: Uint8Array, contentType: string) {
  const { error } = await supabaseAdmin().storage.from(bucket).upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`upload failed: ${error.message}`);
}

export async function removeObjects(bucket: string, paths: string[]) {
  if (paths.length) await supabaseAdmin().storage.from(bucket).remove(paths);
}

export async function signedUpload(bucket: string, path: string) {
  const { data, error } = await supabaseAdmin().storage.from(bucket).createSignedUploadUrl(path, { upsert: true });
  if (error || !data) throw new Error(`could not create upload URL: ${error?.message}`);
  return { path: data.path, token: data.token };
}

export function extFor(contentType: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "audio/webm": "webm",
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/ogg": "ogg",
  };
  return map[contentType] ?? "bin";
}

/** Keeps a short, safe part of the original file name in the storage path (handy for test hints). */
export function safeName(fileName?: string): string {
  if (!fileName) return "";
  const base = fileName.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return base ? `-${base.slice(0, 40)}` : "";
}
