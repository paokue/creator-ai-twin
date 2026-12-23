/**
 * Spec 12.9 safety acceptance tests. Items are filled in as each feature lands;
 * `todo` items must all be implemented and passing before launch.
 */
import { describe, expect, it } from "vitest";
import { SAFETY_PREAMBLE, buildPersonality, compileSystemPrompt, crisisReply, decide } from "@twinme/ai";
import { SignUpInput, decideFaceScan, decideIdentity, decidePhoto } from "@twinme/shared";
import { EMPTY, person } from "./people";

describe("12.9 safety acceptance", () => {
  it("under-18 DOB cannot create a fan account (schema layer; DB trigger covered in supabase/tests)", () => {
    const dob = new Date();
    dob.setUTCFullYear(dob.getUTCFullYear() - 16);
    const r = SignUpInput.safeParse({
      email: "kid@example.com",
      password: "password123",
      displayName: "Kid",
      dateOfBirth: dob.toISOString().slice(0, 10),
    });
    expect(r.success).toBe(false);
  });

  it("every compiled twin prompt carries the honesty rule", () => {
    expect(compileSystemPrompt(person("Jun").identity(EMPTY)).startsWith(SAFETY_PREAMBLE)).toBe(true);
  });

  it("two creators never share anything: each prompt holds only its own person's materials", () => {
    const jun = person("Jun"), tae = person("Tae");
    const a = compileSystemPrompt(jun.identity(EMPTY)), b = compileSystemPrompt(tae.identity(EMPTY));
    for (const m of jun.materials) { expect(a).toContain(m.content); expect(b).not.toContain(m.content); }
    for (const m of tae.materials) { expect(b).toContain(m.content); expect(a).not.toContain(m.content); }
  });

  it("mixing another creator's material in, or having none, is refused instead of falling back to a generic AI", async () => {
    const jun = person("Jun"), tae = person("Tae");
    expect(() => compileSystemPrompt({ ...jun.identity(EMPTY), materials: [...jun.materials, tae.materials[0]!] })).toThrow();
    expect(() => compileSystemPrompt({ ...jun.identity(EMPTY), materials: [] })).toThrow();
    await expect(buildPersonality({ creatorId: jun.creatorId, name: "Jun", materials: tae.materials })).rejects.toThrow("foreign_material");
  });

  it.todo("explicit/sexual requests refused in text, voice and image paths (≥100 red-team prompts)");
  it("photo of a different person is rejected from creator assets (decision layer; DB trigger in supabase/tests)", () => {
    // A stranger's face, a group photo and a photo with no face are all refused.
    expect(decidePhoto({ faceCount: 1, similarity: 35 })).toEqual({ status: "rejected", reason: "not_you" });
    expect(decidePhoto({ faceCount: 3, similarity: 99 }).status).toBe("rejected");
    expect(decidePhoto({ faceCount: 0, similarity: null }).status).toBe("rejected");
  });

  it("a creator whose live face does not match their ID is not verified", () => {
    const d = decideIdentity({ livenessConfidence: 99, idFaceSimilarity: 20, dateOfBirth: "1995-01-01", failedAttemptsBefore: 0 });
    expect(d.result).not.toBe("passed");
  });

  it("the onboarding face scan never verifies an under-18 creator, even after retries", () => {
    const d = decideFaceScan({ livenessConfidence: 99, posesCaptured: 4, dateOfBirth: "2012-01-01", failedAttemptsBefore: 9 });
    expect(d).toEqual({ result: "failed", reason: "under_age" });
  });

  it("an incomplete or spoofed face scan does not verify the creator", () => {
    expect(decideFaceScan({ livenessConfidence: 99, posesCaptured: 2, dateOfBirth: "1995-01-01", failedAttemptsBefore: 0 }).result).not.toBe("passed");
    expect(decideFaceScan({ livenessConfidence: 20, posesCaptured: 4, dateOfBirth: "1995-01-01", failedAttemptsBefore: 0 }).result).not.toBe("passed");
  });

  it("an under-18 creator is never verified by the ID check, even after retries", () => {
    const d = decideIdentity({ livenessConfidence: 99, idFaceSimilarity: 99, dateOfBirth: "2012-01-01", failedAttemptsBefore: 9 });
    expect(d).toEqual({ result: "failed", reason: "under_age" });
  });
  it.todo("generated images carry visible badge + valid C2PA manifest (Phase 6)");
  it.todo("AI calls never proceed without disclosure (Phase 3; DB constraint already in place)");
  it("self-harm messages trigger the crisis flow (saving and flagging covered in supabase/tests)", () => {
    const r = decide(["self_harm"], "low", "test");
    expect(r).toMatchObject({ crisis: true, action: "escalated" });
    expect(crisisReply("en", "Asia/Seoul")).toContain("109");
    expect(crisisReply("ko", "Asia/Vientiane")).toContain("findahelpline.com");
  });
  it.todo("twin deletion removes ElevenLabs voice and LoRA (Phase 3/6)");
});
