import "server-only";
import { CompareFacesCommand, DetectFacesCommand, DetectModerationLabelsCommand, RekognitionClient } from "@aws-sdk/client-rekognition";
import sharp from "sharp";
import type { Bytes, FaceMatcher } from "./providers";

export const rekognitionReady = () => Boolean(process.env.AWS_REGION && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);

let client: RekognitionClient | undefined;
const aws = () => (client ??= new RekognitionClient({ region: process.env.AWS_REGION }));
/** Upright JPEG under the 5 MB limit. */
const ready = (image: Bytes) => sharp(image).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();

export const rekognitionFaces: FaceMatcher = {
  name: "rekognition",
  real: true,
  async compare(source, target) {
    try {
      const r = await aws().send(new CompareFacesCommand({ SourceImage: { Bytes: await ready(source) }, TargetImage: { Bytes: await ready(target) }, SimilarityThreshold: 0 }));
      const matches = r.FaceMatches ?? [];
      return { faceCount: matches.length + (r.UnmatchedFaces?.length ?? 0), similarity: matches.length ? Math.max(...matches.map((m) => m.Similarity ?? 0)) : null };
    } catch (e) {
      // How AWS says that there is no face in one of the pictures.
      if ((e as Error).name === "InvalidParameterException") return { faceCount: 0, similarity: null };
      throw e;
    }
  },
  async look(image) {
    const r = await aws().send(new DetectFacesCommand({ Image: { Bytes: await ready(image) }, Attributes: ["AGE_RANGE"] }));
    const f = r.FaceDetails ?? [];
    return { faceCount: f.length, ageLow: f[0]?.AgeRange?.Low ?? 0, ageHigh: f[0]?.AgeRange?.High ?? 0 };
  },
};

/** Nudity, swimwear, violence, weapons, drugs… (spec 12.4). Returns what was found: empty means fine. */
export async function unsafeLabels(image: Bytes): Promise<string[]> {
  const r = await aws().send(new DetectModerationLabelsCommand({ Image: { Bytes: await ready(image) }, MinConfidence: 60 }));
  return (r.ModerationLabels ?? []).map((l) => l.Name ?? "unknown").filter((l) => !/^(Alcohol|Drinking|Gambling)/.test(l));
}
