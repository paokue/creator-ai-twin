import { devHost } from '../dev-host';
import { supabase } from '../supabase';

export type UploadSlot = { bucket: string; path: string; token: string };

/** Upload a local file (camera, photo library or recording) straight to private storage. */
export async function uploadFile(slot: UploadSlot, uri: string, contentType: string) {
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(slot.bucket).uploadToSignedUrl(slot.path, slot.token, body, { contentType });
  if (error) throw error;
}

/** Content type for a recording, from its file extension (iOS and Android record .m4a). */
export function audioType(uri: string): string {
  const ext = uri.split('?')[0]!.split('.').pop()?.toLowerCase();
  if (ext === 'webm') return 'audio/webm';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'ogg') return 'audio/ogg';
  return 'audio/mp4';
}

/** Content type for a picked image; HEIC stays HEIC, anything unknown is sent as JPEG. */
export function imageType(mimeType?: string | null): string {
  const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
  return mimeType && ok.includes(mimeType) ? mimeType : 'image/jpeg';
}

/**
 * Preview links from a local dev server point at 127.0.0.1/localhost, which on a phone means the
 * phone itself. Point them at the Supabase address the app is configured with instead.
 * Production URLs are untouched.
 */
export function deviceUrl(url: string): string {
  const env = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  const base = env && devHost(env);
  return base ? url.replace(/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?/, base) : url;
}
