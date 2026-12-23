/**
 * Creator verification rules (spec 3.1, 3.2, 12.2, 12.5). Pure functions so the same
 * decisions run in the API and in the safety tests. Thresholds are starting points: tune
 * them against real provider data before launch.
 */
import { MIN_AGE, type Locale } from "./constants";
import { ageOn } from "./schemas";

export const LIVENESS_MIN_CONFIDENCE = 90; // provider liveness confidence, 0–100
export const ID_FACE_MATCH_THRESHOLD = 90; // liveness face vs ID photo, 0–100
export const PHOTO_FACE_MATCH_THRESHOLD = 90; // training photo vs verified reference, 0–100
export const SPEAKER_MATCH_THRESHOLD = 0.8; // voice sample vs live phrase, 0–1
export const LIVE_PHRASE_MIN_SIMILARITY = 0.8; // transcript vs phrase, 0–1
export const LIVE_PHRASE_TTL_MINUTES = 10;
export const MAX_VERIFICATION_ATTEMPTS = 3;
export const VOICE_SCRIPT_MIN_SECONDS = 60;
export const VOICE_SCRIPT_MAX_SECONDS = 180;

// ---------- ID document (checked at publishing) ----------

export type IdentityReason =
  | "ok"
  | "liveness_failed"
  | "face_mismatch"
  | "no_face_on_id"
  | "under_age"
  | "dob_unreadable";

export type IdentityDecision = {
  result: "passed" | "failed" | "manual_review";
  reason: IdentityReason;
};

/**
 * Liveness must pass, the live face must match the ID photo, and the ID must show 18+.
 * After MAX_VERIFICATION_ATTEMPTS failures the case goes to a human (spec 4.1).
 * Under-age is never retried and never sent to review as a pass candidate.
 */
export function decideIdentity(input: {
  livenessConfidence: number;
  idFaceSimilarity: number | null; // null: no face found on the ID
  dateOfBirth: string | null; // ISO date read from the ID
  failedAttemptsBefore: number;
  today?: Date;
}): IdentityDecision {
  let reason: IdentityReason = "ok";
  if (input.livenessConfidence < LIVENESS_MIN_CONFIDENCE) reason = "liveness_failed";
  else if (input.idFaceSimilarity === null) reason = "no_face_on_id";
  else if (input.idFaceSimilarity < ID_FACE_MATCH_THRESHOLD) reason = "face_mismatch";
  else if (!input.dateOfBirth) reason = "dob_unreadable";
  else if (ageOn(new Date(input.dateOfBirth), input.today) < MIN_AGE) reason = "under_age";

  if (reason === "ok") return { result: "passed", reason };
  if (reason === "under_age") return { result: "failed", reason };
  const attempts = input.failedAttemptsBefore + 1;
  return { result: attempts >= MAX_VERIFICATION_ATTEMPTS ? "manual_review" : "failed", reason };
}

// ---------- live face scan (onboarding) ----------

/** Head poses the live scan walks through, like setting up Face ID. */
export const LIVENESS_POSES = ["center", "left", "right", "up"] as const;
export type LivenessPose = (typeof LIVENESS_POSES)[number];

export type FaceScanReason = "ok" | "liveness_failed" | "incomplete_scan" | "under_age" | "dob_unreadable";

/**
 * Onboarding verification (decision 2026-11-27): a live face scan through every pose, by an
 * adult. Age comes from the profile's date of birth here; the ID check at publishing confirms it.
 * Under-age never passes and never goes to review; repeated failures go to a human.
 */
export function decideFaceScan(input: {
  livenessConfidence: number;
  posesCaptured: number;
  dateOfBirth: string | null;
  failedAttemptsBefore: number;
  today?: Date;
}): { result: "passed" | "failed" | "manual_review"; reason: FaceScanReason } {
  let reason: FaceScanReason = "ok";
  if (!input.dateOfBirth) reason = "dob_unreadable";
  else if (ageOn(new Date(input.dateOfBirth), input.today) < MIN_AGE) reason = "under_age";
  else if (input.posesCaptured < LIVENESS_POSES.length) reason = "incomplete_scan";
  else if (input.livenessConfidence < LIVENESS_MIN_CONFIDENCE) reason = "liveness_failed";

  if (reason === "ok") return { result: "passed", reason };
  if (reason === "under_age") return { result: "failed", reason };
  const attempts = input.failedAttemptsBefore + 1;
  return { result: attempts >= MAX_VERIFICATION_ATTEMPTS ? "manual_review" : "failed", reason };
}

// ---------- photos ----------

export type PhotoReason = "ok" | "no_face" | "multiple_faces" | "not_you";

/** A training photo must show exactly one face, and it must be the verified creator. */
export function decidePhoto(input: { faceCount: number; similarity: number | null }): {
  status: "accepted" | "rejected";
  reason: PhotoReason;
} {
  if (input.faceCount === 0) return { status: "rejected", reason: "no_face" };
  if (input.faceCount > 1) return { status: "rejected", reason: "multiple_faces" };
  if (input.similarity === null || input.similarity < PHOTO_FACE_MATCH_THRESHOLD) {
    return { status: "rejected", reason: "not_you" };
  }
  return { status: "accepted", reason: "ok" };
}

// ---------- voice ----------

export type VoiceReason = "ok" | "expired" | "phrase_mismatch" | "not_same_speaker" | "too_short" | "too_long";

function normalize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Share of the phrase's words found in the transcript, in order-insensitive form (0–1). */
export function phraseSimilarity(phrase: string, transcript: string): number {
  const want = normalize(phrase);
  if (want.length === 0) return 0;
  const got = new Set(normalize(transcript));
  return want.filter((w) => got.has(w)).length / want.length;
}

/** The live phrase must be fresh, unused and actually spoken. */
export function decideLivePhrase(input: {
  phrase: string;
  transcript: string;
  expiresAt: Date;
  usedAt: Date | null;
  now?: Date;
}): { status: "accepted" | "rejected"; reason: VoiceReason } {
  const now = input.now ?? new Date();
  if (input.usedAt || now > input.expiresAt) return { status: "rejected", reason: "expired" };
  if (phraseSimilarity(input.phrase, input.transcript) < LIVE_PHRASE_MIN_SIMILARITY) {
    return { status: "rejected", reason: "phrase_mismatch" };
  }
  return { status: "accepted", reason: "ok" };
}

/** A photo of the creator with a fan: exactly these two people, each recognisable as themselves. */
export function decideTogether(input: { creator: { faceCount: number; similarity: number | null }; fan: { faceCount: number; similarity: number | null } }): { ok: boolean; reason: string } {
  const { creator, fan } = input;
  if (creator.faceCount !== 2 || fan.faceCount !== 2) return { ok: false, reason: `faces ${creator.faceCount}` };
  if ((creator.similarity ?? 0) < PHOTO_FACE_MATCH_THRESHOLD) return { ok: false, reason: "not_the_creator" };
  if ((fan.similarity ?? 0) < PHOTO_FACE_MATCH_THRESHOLD) return { ok: false, reason: "not_the_fan" };
  return { ok: true, reason: "ok" };
}

/** A fan's selfie: one face, clearly an adult, and not the creator themselves. */
export function decideSelfie(input: { faceCount: number; ageLow: number; ageHigh: number }): "ok" | "no_face" | "several_faces" | "looks_young" {
  if (input.faceCount === 0) return "no_face";
  if (input.faceCount > 1) return "several_faces";
  return (input.ageLow + input.ageHigh) / 2 < 20 ? "looks_young" : "ok";
}

/** Guided-script recordings must be the same speaker as the live phrase, and long enough. */
export function decideVoiceSample(input: { speakerScore: number; durationSeconds: number }): {
  status: "accepted" | "rejected";
  reason: VoiceReason;
} {
  if (input.durationSeconds < VOICE_SCRIPT_MIN_SECONDS) return { status: "rejected", reason: "too_short" };
  if (input.durationSeconds > VOICE_SCRIPT_MAX_SECONDS) return { status: "rejected", reason: "too_long" };
  if (input.speakerScore < SPEAKER_MATCH_THRESHOLD) return { status: "rejected", reason: "not_same_speaker" };
  return { status: "accepted", reason: "ok" };
}

// ---------- live phrase generator ----------

const WORDS = {
  en: {
    a: ["bright", "quiet", "golden", "gentle", "silver", "happy", "purple", "sunny", "brave", "lucky", "cozy", "early"],
    n: ["morning", "river", "garden", "window", "teacup", "harbor", "meadow", "lantern", "notebook", "bicycle", "pillow", "rainbow"],
    v: ["sings", "waits", "shines", "travels", "dances", "rests", "glows", "wanders"],
  },
  ko: {
    a: ["밝은", "조용한", "황금빛", "부드러운", "은빛", "행복한", "보라색", "따뜻한", "용감한", "포근한", "이른", "작은"],
    n: ["아침", "강물", "정원", "창문", "찻잔", "항구", "초원", "등불", "공책", "자전거", "베개", "무지개"],
    v: ["노래해요", "기다려요", "빛나요", "여행해요", "춤춰요", "쉬어요", "반짝여요", "걸어가요"],
  },
  vi: {
    a: ["sáng", "yên tĩnh", "vàng", "dịu dàng", "bạc", "vui vẻ", "tím", "ấm áp", "dũng cảm", "may mắn", "nhỏ", "xanh"],
    n: ["buổi sáng", "dòng sông", "khu vườn", "cửa sổ", "tách trà", "bến cảng", "cánh đồng", "đèn lồng", "quyển vở", "xe đạp", "chiếc gối", "cầu vồng"],
    v: ["ca hát", "chờ đợi", "tỏa sáng", "du lịch", "nhảy múa", "nghỉ ngơi", "lấp lánh", "dạo chơi"],
  },
} as const;

/**
 * A random, hard-to-prerecord phrase: two adjective–noun pairs, a verb and a number,
 * e.g. "golden teacup and quiet harbor shines 47". `random` is injectable for tests.
 * Korean uses 그리고 ("and") so no particle has to agree with a random noun. In Vietnamese the adjective follows its noun.
 */
export function generateLivePhrase(locale: Locale, random: () => number = Math.random): string {
  const w = WORDS[locale];
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const num = 10 + Math.floor(random() * 90);
  if (locale === "vi") return `${pick(w.n)} ${pick(w.a)} và ${pick(w.n)} ${pick(w.a)} ${pick(w.v)} ${num}`;
  return locale === "ko"
    ? `${pick(w.a)} ${pick(w.n)} 그리고 ${pick(w.a)} ${pick(w.n)}, ${num} ${pick(w.v)}`
    : `${pick(w.a)} ${pick(w.n)} and ${pick(w.a)} ${pick(w.n)} ${pick(w.v)} ${num}`;
}
