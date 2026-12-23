import { describe, expect, it } from "vitest";
import {
  MAX_VERIFICATION_ATTEMPTS,
  decideFaceScan,
  decideIdentity,
  decideLivePhrase,
  decidePhoto,
  decideSelfie,
  decideTogether,
  decideVoiceSample,
  generateLivePhrase,
  phraseSimilarity,
} from "./verification";

const today = new Date("2026-11-27");
const adult = "1995-06-15";

describe("decideIdentity", () => {
  const ok = { livenessConfidence: 99, idFaceSimilarity: 97, dateOfBirth: adult, failedAttemptsBefore: 0, today };

  it("passes a live, matching adult", () => {
    expect(decideIdentity(ok)).toEqual({ result: "passed", reason: "ok" });
  });
  it("fails a spoofed liveness check", () => {
    expect(decideIdentity({ ...ok, livenessConfidence: 40 }).reason).toBe("liveness_failed");
  });
  it("fails when the live face is not the person on the ID", () => {
    expect(decideIdentity({ ...ok, idFaceSimilarity: 30 })).toEqual({ result: "failed", reason: "face_mismatch" });
  });
  it("rejects minors outright, never sending them to review", () => {
    const d = decideIdentity({ ...ok, dateOfBirth: "2010-01-01", failedAttemptsBefore: 5 });
    expect(d).toEqual({ result: "failed", reason: "under_age" });
  });
  it(`sends the case to manual review after ${MAX_VERIFICATION_ATTEMPTS} failed attempts`, () => {
    const d = decideIdentity({ ...ok, idFaceSimilarity: 30, failedAttemptsBefore: MAX_VERIFICATION_ATTEMPTS - 1 });
    expect(d.result).toBe("manual_review");
  });
});

describe("decideFaceScan", () => {
  const ok = { livenessConfidence: 99, posesCaptured: 4, dateOfBirth: adult, failedAttemptsBefore: 0, today };
  it("passes a complete live scan by an adult", () => {
    expect(decideFaceScan(ok)).toEqual({ result: "passed", reason: "ok" });
  });
  it("needs every pose and a live face", () => {
    expect(decideFaceScan({ ...ok, posesCaptured: 2 }).reason).toBe("incomplete_scan");
    expect(decideFaceScan({ ...ok, livenessConfidence: 30 }).reason).toBe("liveness_failed");
  });
  it("never passes a minor, even after retries", () => {
    expect(decideFaceScan({ ...ok, dateOfBirth: "2011-05-05", failedAttemptsBefore: 7 })).toEqual({
      result: "failed",
      reason: "under_age",
    });
  });
  it("goes to manual review after repeated failures", () => {
    expect(decideFaceScan({ ...ok, livenessConfidence: 10, failedAttemptsBefore: MAX_VERIFICATION_ATTEMPTS - 1 }).result).toBe(
      "manual_review",
    );
  });
});

describe("decidePhoto", () => {
  it("accepts a single matching face", () => {
    expect(decidePhoto({ faceCount: 1, similarity: 96 }).status).toBe("accepted");
  });
  it("rejects no face, group photos and other people", () => {
    expect(decidePhoto({ faceCount: 0, similarity: null }).reason).toBe("no_face");
    expect(decidePhoto({ faceCount: 2, similarity: 99 }).reason).toBe("multiple_faces");
    expect(decidePhoto({ faceCount: 1, similarity: 40 }).reason).toBe("not_you");
  });
});

describe("photos together", () => {
  const two = (similarity: number | null) => ({ faceCount: 2, similarity });
  it("needs exactly the creator and the fan", () => {
    expect(decideTogether({ creator: two(97), fan: two(95) }).ok).toBe(true);
    expect(decideTogether({ creator: two(97), fan: two(40) }).reason).toBe("not_the_fan");
    expect(decideTogether({ creator: two(50), fan: two(95) }).reason).toBe("not_the_creator");
    for (const faceCount of [0, 1, 3]) expect(decideTogether({ creator: { faceCount, similarity: 99 }, fan: { faceCount, similarity: 99 } }).ok).toBe(false);
  });
  it("takes a selfie of one adult only", () => {
    expect(decideSelfie({ faceCount: 1, ageLow: 22, ageHigh: 30 })).toBe("ok");
    expect(decideSelfie({ faceCount: 1, ageLow: 12, ageHigh: 18 })).toBe("looks_young");
    expect(decideSelfie({ faceCount: 2, ageLow: 22, ageHigh: 30 })).toBe("several_faces");
  });
});

describe("live phrase", () => {
  const phrase = "golden teacup and quiet harbor shines 47";
  const base = { phrase, expiresAt: new Date("2026-11-27T10:10:00Z"), usedAt: null, now: new Date("2026-11-27T10:00:00Z") };

  it("accepts the phrase read aloud, ignoring punctuation and case", () => {
    expect(decideLivePhrase({ ...base, transcript: "Golden teacup, and quiet harbor shines 47." }).status).toBe("accepted");
  });
  it("rejects a different recording", () => {
    expect(decideLivePhrase({ ...base, transcript: "hello everyone welcome back to my channel" }).reason).toBe("phrase_mismatch");
  });
  it("rejects expired or reused phrases", () => {
    expect(decideLivePhrase({ ...base, transcript: phrase, now: new Date("2026-11-27T11:00:00Z") }).reason).toBe("expired");
    expect(decideLivePhrase({ ...base, transcript: phrase, usedAt: new Date() }).reason).toBe("expired");
  });
  it("generates varied phrases in every language", () => {
    const seq = [0.1, 0.5, 0.9, 0.3, 0.7, 0.2];
    let i = 0;
    const r = () => seq[i++ % seq.length]!;
    expect(generateLivePhrase("en", r)).toMatch(/\d{2}$/);
    expect(generateLivePhrase("ko", r)).toContain("그리고");
    expect(generateLivePhrase("vi", r)).toMatch(/ và .+ \d{2}$/);
    expect(phraseSimilarity("a b c d", "a b x y")).toBe(0.5);
  });
});

describe("decideVoiceSample", () => {
  it("requires the same speaker and 1–3 minutes of audio", () => {
    expect(decideVoiceSample({ speakerScore: 0.93, durationSeconds: 95 }).status).toBe("accepted");
    expect(decideVoiceSample({ speakerScore: 0.4, durationSeconds: 95 }).reason).toBe("not_same_speaker");
    expect(decideVoiceSample({ speakerScore: 0.93, durationSeconds: 20 }).reason).toBe("too_short");
    expect(decideVoiceSample({ speakerScore: 0.93, durationSeconds: 400 }).reason).toBe("too_long");
  });
});
