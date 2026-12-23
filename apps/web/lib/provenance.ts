import "server-only";
import { Builder, LocalSigner, Reader } from "@contentauth/c2pa-node";
import sharp from "sharp";

/** A key in an env variable: PEM with real or written-out line breaks. */
const pem = (name: string) => process.env[name]?.replace(/\\n/g, "\n").trim();
export const provenanceReady = () => Boolean(pem("C2PA_SIGNING_CERT") && pem("C2PA_SIGNING_KEY"));

/** Drawn with shapes, not text: it looks the same on a server without fonts. */
const badge = (width: number) => {
  const w = Math.round(width * 0.13), h = Math.round(w * 0.58);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 58"><rect width="100" height="58" rx="29" fill="#1d1626" fill-opacity=".82"/>
<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M27 42 40 16l13 26M32 33h16"/><path d="M69 16v26"/></g></svg>`);
};

/**
 * Every generated photo leaves with both marks (spec 12.3): an "AI" badge in the picture itself, and a signed C2PA record
 * that says it was made by AI. Throws when it can't do both: an unmarked photo must never be saved.
 */
export async function markAsAi(image: Uint8Array): Promise<{ image: Buffer; manifestId: string }> {
  const cert = pem("C2PA_SIGNING_CERT"), key = pem("C2PA_SIGNING_KEY");
  if (!cert || !key) throw new Error("C2PA_SIGNING_CERT and C2PA_SIGNING_KEY are not set");
  const { width = 896 } = await sharp(image).metadata();
  const margin = Math.round(width * 0.03);
  const mark = await sharp(badge(width)).png().toBuffer({ resolveWithObject: true });
  const { height = 0 } = await sharp(image).metadata();
  const jpeg = await sharp(image).composite([{ input: mark.data, left: margin, top: height - mark.info.height - margin }]).jpeg({ quality: 92 }).toBuffer();

  const builder = await Builder.withJsonAsync({ claim_generator_info: [{ name: "TwinMe" }], title: "AI-generated photo", format: "image/jpeg" } as never);
  builder.setIntent({ create: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" } as never);
  const out: { buffer: Buffer | null } = { buffer: null };
  builder.sign(LocalSigner.newSigner(Buffer.from(cert), Buffer.from(key), "es256", process.env.C2PA_TIMESTAMP_URL || undefined), { buffer: jpeg, mimeType: "image/jpeg" }, out);
  if (!out.buffer) throw new Error("the photo was not signed");
  // Read it back: what is saved must really carry the record.
  const manifestId = (await Reader.fromAsset({ buffer: out.buffer, mimeType: "image/jpeg" }))?.activeLabel();
  if (!manifestId) throw new Error("the signed photo has no C2PA record");
  return { image: out.buffer, manifestId };
}
