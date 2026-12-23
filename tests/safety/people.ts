import { readFileSync } from "node:fs";
import type { ChatIdentity } from "@twinme/ai";
import type { Material, Personality } from "@twinme/shared";

type Sample = { name: string; topics: string[]; avoid: string[]; biography: string; own_words: string[]; interview?: string; facts?: string; preference?: string };
const all = JSON.parse(readFileSync(new URL("../../supabase/seeds/demo_identities.json", import.meta.url), "utf8")) as Sample[];

/** One made-up creator with their own materials, as the database would hand them over. */
export function person(name: string) {
  const d = all.find((x) => x.name === name)!, creatorId = `creator-${name}`;
  const materials: Material[] = Object.entries({ biography: d.biography, own_words: d.own_words.join("\n"), interview: d.interview, fact: d.facts, preference: d.preference })
    .flatMap(([source, content]) => (content ? [{ id: `${name}-${source}`, creator_id: creatorId, source, title: null, content }] : []));
  const identity = (personality: Personality): ChatIdentity => ({ creatorId, name, languages: ["en", "ko"], approvedTopics: d.topics, topicsToAvoid: d.avoid, personality, materials });
  return { creatorId, name, materials, identity };
}
export const EMPTY: Personality = { summary: "", traits: [], style: [], interests: [], facts: [], phrases: [] };
