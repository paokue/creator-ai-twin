import { describe, expect, it } from "vitest";
import { DISCLOSURE, SUPPORTED_LOCALES, SignUpInput, ageOn } from "./index";

describe("SignUpInput", () => {
  const base = { email: "a@b.co", password: "password123", displayName: "A" };

  it("rejects under-18 DOB (spec 12.9)", () => {
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() - 17);
    const r = SignUpInput.safeParse({ ...base, dateOfBirth: d.toISOString().slice(0, 10) });
    expect(r.success).toBe(false);
  });

  it("accepts an adult", () => {
    expect(SignUpInput.safeParse({ ...base, dateOfBirth: "1990-01-01" }).success).toBe(true);
  });

  it("computes age around birthdays", () => {
    expect(ageOn(new Date("2008-11-27"), new Date("2026-11-26"))).toBe(17);
    expect(ageOn(new Date("2008-11-26"), new Date("2026-11-26"))).toBe(18);
  });
});

describe("disclosure strings", () => {
  it("exist for every supported locale", () => {
    for (const l of SUPPORTED_LOCALES) {
      expect(DISCLOSURE[l].profileNote("Mina")).toContain("Mina");
      expect(DISCLOSURE[l].spokenCallIntro("Mina")).toContain("Mina");
      // Softened copy must still say AI (spec 12.1).
      expect(DISCLOSURE[l].profileNote("Mina")).toContain("AI");
      expect(DISCLOSURE[l].chatNotice("Mina")).toMatch(/Mina.*AI|AI.*Mina/);
      expect(DISCLOSURE[l].chatLine("Mina")).toMatch(/Mina.*AI/);
      expect(DISCLOSURE[l].spokenCallIntro("Mina")).toContain("AI");
    }
  });
});
