/**
 * Gives the sample creators made-up materials (supabase/seeds/demo_identities.json) and builds each identity from them,
 * through the same build as a real creator: `pnpm demo:identities`. LOCAL DATABASE ONLY. Costs a few cents each.
 * `pnpm demo:identities 1 7` does only those (the "n" in the file).
 */
import { readFileSync } from "node:fs";
import { buildPersonality } from "@twinme/ai";
import { CONSENT_VERSIONS, type Material } from "@twinme/shared";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(url.replace(/\/$/, ""))) throw new Error("Sample creators are for a local database only");
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Demo = { n: number; name: string; category: string; topics: string[]; avoid: string[]; biography: string; own_words: string[]; interview?: string; facts?: string; preference?: string };
const all = JSON.parse(readFileSync(new URL("../../../supabase/seeds/demo_identities.json", import.meta.url), "utf8")) as Demo[];
const only = process.argv.slice(2).map(Number);

async function build(d: Demo) {
  const id = d.n === 6 ? "d2000000-0000-0000-0000-000000000001" : `d2000000-0000-0000-0000-${String(100 + d.n).padStart(12, "0")}`;
  const check = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const creator = check(await db.from("creators").select("profile_id").eq("id", id).maybeSingle()) as { profile_id: string } | null;
  if (!creator) return console.log(`${d.name}: not in this database, run pnpm db:demo first`);
  check(await db.from("consents").insert((["training_storage", "ai_personality", "commercial_use"] as const).map((t) => ({ profile_id: creator.profile_id, consent_type: t, consent_version: CONSENT_VERSIONS[t], granted: true }))));
  check(await db.from("creators").update({ professional_name: d.name, category: d.category }).eq("id", id));
  check(await db.from("twins").update({ approved_topics: d.topics, topics_to_avoid: d.avoid }).eq("creator_id", id));
  check(await db.from("persona_sources").delete().eq("creator_id", id));
  const texts = { biography: d.biography, own_words: d.own_words.join("\n"), interview: d.interview, fact: d.facts, preference: d.preference };
  const materials = check(await db.from("persona_sources").insert(Object.entries(texts).flatMap(([source, content]) => (content ? [{ creator_id: id, source, content }] : [])))
    .select("id, creator_id, source, title, content")) as Material[];
  const buildId = check(await db.rpc("start_identity_build", { p_creator: id, p_system: "personality", p_provider: "claude", p_sources: materials.map((m) => m.id) })) as string;
  try {
    const personality = await buildPersonality({ creatorId: id, name: d.name, materials });
    if (!check(await db.rpc("finish_identity_build", { p_build: buildId, p_ref: null, p_result: personality }))) throw new Error("permission taken back");
    check(await db.from("twins").update({ status: "live", published_at: new Date(Date.now() - d.n * 60_000).toISOString() }).eq("creator_id", id));
    console.log(`${d.name}: ${personality.summary}`);
  } catch (e) {
    await db.from("identity_builds").update({ status: "failed", error: String(e), finished_at: new Date().toISOString() }).eq("id", buildId);
    console.log(`${d.name}: FAILED ${e}`);
    process.exitCode = 1;
  }
}
await Promise.all(all.filter((d) => !only.length || only.includes(d.n)).map(build));
