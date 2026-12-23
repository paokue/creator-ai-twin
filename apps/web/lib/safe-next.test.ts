import { expect, test } from "vitest";
import { safeNext } from "./safe-next";

test("only our own pages are allowed after signing in", () => {
  for (const ok of ["/en/onboarding", "/ko", "/vi/dashboard?x=1"]) expect(safeNext(ok, "/en")).toBe(ok);
  for (const bad of [null, "", "//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com/en", "/api/me", "en/dashboard"]) expect(safeNext(bad, "/en")).toBe("/en");
});
