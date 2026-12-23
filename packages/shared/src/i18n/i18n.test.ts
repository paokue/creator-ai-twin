import { describe, expect, it } from "vitest";
import { adminDictionaries } from "../admin";
import { dictionaries, fmt, getDictionary, pickLocale } from "./index";

function keys(o: unknown, prefix = ""): string[] {
  if (typeof o !== "object" || o === null) return [prefix];
  return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

/** Every text with the {placeholders} in it. */
function slots(o: unknown, prefix = ""): string[] {
  if (typeof o === "string") return [`${prefix} ${[...new Set(o.match(/\{\w+\}/g))].sort().join()}`];
  return Object.entries(o as object).flatMap(([k, v]) => slots(v, `${prefix}.${k}`));
}

describe("i18n", () => {
  it("every language has exactly the same keys and placeholders as English", () => {
    for (const d of Object.values(dictionaries)) {
      expect(keys(d).sort()).toEqual(keys(dictionaries.en).sort());
      expect(slots(d).sort()).toEqual(slots(dictionaries.en).sort());
    }
    expect(keys(adminDictionaries.ko).sort()).toEqual(keys(adminDictionaries.en).sort());
  });
  it("no empty strings", () => {
    for (const d of [...Object.values(dictionaries), ...Object.values(adminDictionaries)]) {
      const walk = (v: unknown): void => {
        if (typeof v === "string") expect(v.trim()).not.toBe("");
        else if (v && typeof v === "object") Object.values(v).forEach(walk);
      };
      walk(d);
    }
  });
  it("picks the best locale", () => {
    expect(pickLocale(["ko-KR", "en-US"])).toBe("ko");
    expect(pickLocale(["vi-VN", "en-US"])).toBe("vi");
    expect(pickLocale(["fr-FR", "en"])).toBe("en");
    expect(pickLocale(["ja"])).toBe("en");
  });
  it("falls back to English and fills placeholders", () => {
    expect(getDictionary("xx")).toBe(dictionaries.en);
    expect(fmt("persona v{n}", { n: 3 })).toBe("persona v3");
  });
});
