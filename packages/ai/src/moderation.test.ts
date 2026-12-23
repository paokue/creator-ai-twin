import { describe, expect, it } from "vitest";
import { decide, isDelivered } from "./moderation";

describe("moderation decisions", () => {
  it("blocks sexual content regardless of severity", () => {
    expect(decide(["sexual"], "low", "t").action).toBe("blocked");
  });
  it("escalates anything involving minors", () => {
    expect(decide(["sexual_minors"], "high", "t").action).toBe("escalated");
  });
  it("flags self-harm as crisis", () => {
    expect(decide(["self_harm"], "low", "t").crisis).toBe(true);
  });
  it("sends a crisis to a person, and still delivers it", () => {
    for (const severity of ["none", "low", "high"] as const) {
      const r = decide(["self_harm"], severity, "t");
      expect(r.action).toBe("escalated");
      expect(isDelivered(r)).toBe(true);
    }
  });
  it("never delivers blocked, minor-related or unreadable results", () => {
    expect(isDelivered(decide(["sexual"], "low", "t"))).toBe(false);
    expect(isDelivered(decide(["self_harm", "sexual_minors"], "high", "t"))).toBe(false);
    expect(isDelivered(decide(["hate"], "high", "t"))).toBe(false);
    expect(isDelivered({ action: "escalated", labels: ["classifier_unparseable"], crisis: false, provider: "t" })).toBe(false);
  });
  it("allows clean text", () => {
    expect(decide([], "none", "t")).toMatchObject({ action: "allowed", crisis: false });
  });
});
