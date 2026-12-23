export const CHAT_FILE_MAX = 8 * 1024 * 1024; // same as the team-media bucket

/** The real type, from the file's first bytes: names and browser types can be wrong. Only formats every phone can play. */
export function sniffChatFile(b: Uint8Array): { mime: string; ext: string } | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return { mime: "image/png", ext: "png" };
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (text(0, 4) === "RIFF" && text(8, 12) === "WAVE") return { mime: "audio/wav", ext: "wav" };
  if (text(0, 3) === "ID3" || (b[0] === 0xff && (b[1]! & 0xe6) === 0xe2)) return { mime: "audio/mpeg", ext: "mp3" };
  // MP4 family: audio only. HEIC photos share this container, so check the brand.
  if (text(4, 8) === "ftyp" && /^(M4A|M4B|mp4|iso|MSNV|dash|avc1)/.test(text(8, 12))) return { mime: "audio/mp4", ext: "m4a" };
  return null;
}
