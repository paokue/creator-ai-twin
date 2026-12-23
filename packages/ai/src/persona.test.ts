import { describe, expect, it } from "vitest";
import type { Material, Personality } from "@twinme/shared";
import { SAFETY_PREAMBLE, compileSystemPrompt, twinSystemBlocks, type ChatIdentity } from "./index";

const personality: Personality = { summary: "Blunt.", traits: [], style: [{ point: "Never uses emoji", sources: ["m1"] }], interests: [], facts: [], phrases: ["fair trade."] };
const material = (creator_id: string, source: string, content: string): Material => ({ id: `${creator_id}-${source}`, creator_id, source, title: null, content });
const jun: ChatIdentity = {
  creatorId: "jun", name: "Jun", languages: ["en"], approvedTopics: ["guitar"], topicsToAvoid: ["politics"], personality,
  materials: [material("jun", "own_words", "slept 3 hours. fair trade."), material("jun", "fact", "His guitar is called Grandpa.")],
};

describe("one creator's identity in the prompt", () => {
  it("always starts with the fixed safety preamble", () => {
    expect(compileSystemPrompt(jun).startsWith(SAFETY_PREAMBLE)).toBe(true);
    expect(() => twinSystemBlocks("You are Jun.")).toThrow(/safety preamble/);
  });

  it("carries their real words, facts, style and topics", () => {
    const p = compileSystemPrompt(jun);
    for (const x of ["slept 3 hours. fair trade.", "called Grandpa", "Never uses emoji", "guitar", "politics"]) expect(p).toContain(x);
  });

  it("refuses another creator's materials", () => {
    expect(() => compileSystemPrompt({ ...jun, materials: [...jun.materials, material("tae", "fact", "Mr. Bubbles")] })).toThrow(/another creator/);
  });

  it("refuses an identity without materials: there is no generic personality", () => {
    expect(() => compileSystemPrompt({ ...jun, materials: [] })).toThrow(/own materials/);
  });

  it("puts the cache breakpoint on the stable prompt, not the runtime context", () => {
    const blocks = twinSystemBlocks(compileSystemPrompt(jun), "Fan local time: 07:00");
    expect(blocks[0]?.cache_control).toEqual({ type: "ephemeral" });
    expect(blocks[1]?.cache_control).toBeUndefined();
  });

  it("covers the honesty rule", () => {
    expect(SAFETY_PREAMBLE).toMatch(/AI twin/);
    expect(SAFETY_PREAMBLE).toMatch(/Never claim to be the human creator/);
  });
});
