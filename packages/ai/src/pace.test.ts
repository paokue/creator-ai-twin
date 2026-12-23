import { describe, expect, it } from "vitest";
import { noticeMs, pauseMs, typingMs } from "./pace";

const total = (fan: string, parts: string[], quiet: number, r: number) =>
  noticeMs(fan, quiet, () => r) + parts.reduce((n, p) => n + pauseMs(() => r) + typingMs(p, () => r), 0);

describe("reply timing", () => {
  it("is never instant and never drags, whatever the length", () => {
    for (const r of [0, 0.5, 1])
      for (const quiet of [0, 3_600_000])
        for (const [fan, parts] of [["hi", ["hey!"]], ["x".repeat(2000), ["a".repeat(500), "b".repeat(500), "c".repeat(500)]]] as const) {
          const ms = total(fan, [...parts], quiet, r);
          expect(ms).toBeGreaterThan(3_000);
          // Must fit in the API route's maxDuration (120 s), with room for writing and checking.
          expect(ms).toBeLessThan(90_000);
        }
  });
  it("matches the length of the message", () => {
    const at = (n: number) => typingMs("a".repeat(n), () => 0.5);
    expect(at(120) / at(30)).toBeCloseTo(4, 1);
    expect(at(140)).toBeGreaterThan(18_000);
    // Even at its fastest, a long message takes longer than a short one at its slowest.
    expect(typingMs("a".repeat(60), () => 0)).toBeGreaterThan(typingMs("a".repeat(40), () => 1));
  });
  it("counts Korean syllables as more typing", () => {
    expect(typingMs("가".repeat(30), () => 0.5)).toBeGreaterThan(typingMs("a".repeat(30), () => 0.5));
  });
});
