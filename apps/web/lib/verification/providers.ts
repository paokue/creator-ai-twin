import "server-only";
import { sameSpeaker, speakerCheckReady, transcribeSpeech } from "@twinme/ai";
import { LIVENESS_POSES, type LivenessPose } from "@twinme/shared";
import { rekognitionFaces, rekognitionReady } from "./rekognition";

/**
 * Pluggable verification providers (spec 6). Each part becomes real as soon as its keys are set:
 *   faces  AWS Rekognition (AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY)
 *   voice  ElevenLabs Scribe for the phrase + pyannoteAI for "same speaker" (ELEVENLABS_API_KEY, PYANNOTE_API_KEY)
 *   liveness, document  only the TEST stand-in so far
 * Stand-ins let the onboarding run locally, refuse to run in production, and never count for training a model or a
 * voice: those need `real` checks (lib/identity.ts).
 */

export type Bytes = Uint8Array;

export interface LivenessProvider {
  /**
   * Start a live face scan. In test mode the device uploads one frame per pose
   * (center, left, right, up) to `uploads`; with AWS the device streams to AWS instead.
   */
  createSession(creatorId: string): Promise<{
    sessionId: string;
    mode: "test" | "aws";
    uploads?: { pose: LivenessPose; path: string }[];
  }>;
  /** Liveness confidence (0–100), how many poses were seen, and the reference (front) face. */
  getResult(sessionId: string, ctx: { creatorId: string; download: (path: string) => Promise<Bytes | null> }): Promise<{
    confidence: number;
    posesCaptured: number;
    referenceImage: Bytes | null;
    framePaths: string[]; // cleaned up after the decision
  }>;
}

export interface DocumentProvider {
  /** Read an ID document: date of birth and the face photo printed on it. */
  read(image: Bytes, ctx: { profileDateOfBirth: string | null }): Promise<{ dateOfBirth: string | null; faceImage: Bytes | null }>;
}

export interface FaceMatcher {
  name: string;
  real: boolean;
  /** Faces found in `target`, and similarity (0–100) of the best match to `source`. */
  compare(source: Bytes, target: Bytes, hint?: string): Promise<{ faceCount: number; similarity: number | null }>;
  /** How many faces, and how old the first one looks. */
  look(image: Bytes): Promise<{ faceCount: number; ageLow: number; ageHigh: number }>;
}

export interface VoiceVerifier {
  name: string;
  real: boolean;
  transcribe(audio: Bytes, ctx: { contentType: string; locale: string; expectedPhrase: string; hint?: string }): Promise<string>;
  /** Same-speaker score (0–1) between two recordings. */
  speakerSimilarity(reference: Bytes, sample: Bytes, hint?: string): Promise<number>;
}

export type VerificationProviders = {
  name: string;
  liveness: LivenessProvider;
  document: DocumentProvider;
  faces: FaceMatcher;
  voice: VoiceVerifier;
};

// ---------------------------------------------------------------------------
// Test provider: deterministic, local only. File-name hints let you try every path:
//   photos:  "other" / "stranger" → not you · "group" → several faces · "noface" → no face
//   voice:   "wrong" → live phrase not spoken · "other" → different speaker
// ---------------------------------------------------------------------------

const testProviders: VerificationProviders = {
  name: "test",
  liveness: {
    async createSession(creatorId) {
      const sessionId = crypto.randomUUID();
      const uploads = LIVENESS_POSES.map((pose) => ({ pose, path: `${creatorId}/liveness/${sessionId}/${pose}.jpg` }));
      return { sessionId, mode: "test", uploads };
    },
    async getResult(sessionId, { creatorId, download }) {
      // Simulated liveness: every pose frame must arrive. AWS Face Liveness does the real check.
      const framePaths = LIVENESS_POSES.map((pose) => `${creatorId}/liveness/${sessionId}/${pose}.jpg`);
      const frames = await Promise.all(framePaths.map((p) => download(p)));
      const posesCaptured = frames.filter(Boolean).length;
      return {
        confidence: posesCaptured === LIVENESS_POSES.length ? 99 : 0,
        posesCaptured,
        referenceImage: frames[0] ?? null,
        framePaths,
      };
    },
  },
  document: {
    async read(image, { profileDateOfBirth }) {
      // A real KYC provider reads the DOB from the document; the test provider uses the profile's.
      return { dateOfBirth: profileDateOfBirth, faceImage: image };
    },
  },
  faces: {
    name: "test",
    real: false,
    async compare(_source, _target, hint = "") {
      if (/noface/i.test(hint)) return { faceCount: 0, similarity: null };
      if (/group/i.test(hint)) return { faceCount: 3, similarity: 97 };
      if (/other|stranger/i.test(hint)) return { faceCount: 1, similarity: 18 };
      return { faceCount: 1, similarity: 96 };
    },
    async look() {
      return { faceCount: 1, ageLow: 25, ageHigh: 32 };
    },
  },
  voice: {
    name: "test",
    real: false,
    async transcribe(_audio, { expectedPhrase, hint = "" }) {
      return /wrong/i.test(hint) ? "hello everyone welcome back" : expectedPhrase;
    },
    async speakerSimilarity(_reference, _sample, hint = "") {
      return /other/i.test(hint) ? 0.35 : 0.93;
    },
  },
};

const speech: VoiceVerifier = {
  name: "elevenlabs+pyannote",
  real: true,
  transcribe: (audio, { contentType, locale }) => transcribeSpeech(audio, contentType, locale),
  speakerSimilarity: (reference, sample) => sameSpeaker(reference, sample),
};

const standInAllowed = () => process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_VERIFICATION === "true";
function standIn<T>(part: string, value: T): T {
  if (!standInAllowed()) throw new Error(`No real ${part} check is connected, and the test stand-in cannot run in production (see .env.example).`);
  return value;
}

export const faceMatcher = (): FaceMatcher => (rekognitionReady() ? rekognitionFaces : standIn("face", testProviders.faces));
export const voiceVerifier = (): VoiceVerifier => (speakerCheckReady() ? speech : standIn("voice", testProviders.voice));

/** The live scan (and, later, the ID reader). */
export function verificationProviders(): Pick<VerificationProviders, "name" | "liveness" | "document"> {
  const name = process.env.VERIFICATION_PROVIDER ?? "test";
  if (name === "test") return standIn("live scan", testProviders);
  throw new Error(`Verification provider "${name}" is not implemented yet (available: test).`);
}
