import { describe, expect, it } from "vitest";
import { crisisReply } from "./crisis";

describe("crisis reply", () => {
  it("gives the number for the fan's country, in their language", () => {
    expect(crisisReply("ko", "Asia/Seoul")).toContain("109");
    expect(crisisReply("en", "America/Indiana/Knox")).toContain("988");
    // Not open around the clock: the hours are part of the answer, and the emergency numbers and directory always follow.
    for (const lang of ["en", "ko", "vi"] as const) {
      const text = crisisReply(lang, "Asia/Ho_Chi_Minh");
      for (const part of ["096 306 1414", "13:00–20:30", "115", "findahelpline.com"]) expect(text).toContain(part);
    }
    expect(crisisReply("vi", "Asia/Seoul")).toContain("109");
  });
  it("never guesses a number for an unknown place", () => {
    for (const tz of ["Asia/Vientiane", "America/Sao_Paulo", "nonsense", ""]) {
      for (const lang of ["en", "ko", "vi"] as const) {
        const text = crisisReply(lang, tz);
        expect(text).toContain("findahelpline.com");
        expect(text).not.toMatch(/\d{3}/);
      }
    }
  });
});
