import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Material } from "@twinme/shared";
import { BuildError, buildPersonality, checkedPersonality, cloneVoice, deleteVoice, generatePhoto, missingMaterials, NOTICE_VOICE, photoPrompt, sameSpeaker, SAMPLE_VOICE, speak, speakable, speakCallNotice, speakSample, stillBacked, startAppearanceTraining, triggerWord } from "./index";

const m = (id: string, source: string, content: string, creator_id = "a"): Material => ({ id, creator_id, source, title: null, content });
const materials = [m("id1", "biography", "Jun studied engineering."), m("id2", "own_words", "Slept 3 hours. Fair trade.")];
const point = (p: string, ...sources: string[]) => ({ point: p, sources });

describe("personality build", () => {
  const draft = {
    summary: "Dry.", interests: [], facts: [point("Engineer", "S1"), point("Born in 1990", "S9"), point("Married")],
    traits: [point("a", "S1"), point("b", "S2"), point("c", "S1", "S2")], style: [point("a", "S2"), point("b", "S2"), point("c", "S2")],
    phrases: ["fair trade.", "you got this!"],
  };
  it("keeps only what the materials show", () => {
    const p = checkedPersonality(draft, materials);
    expect(p.facts).toEqual([{ point: "Engineer", sources: ["id1"] }]);
    expect(p.phrases).toEqual(["fair trade."]); // the other one is not theirs
    expect(p.traits[2]!.sources).toEqual(["id1", "id2"]);
  });
  it("fails instead of making a vague personality", () => {
    expect(() => checkedPersonality({ ...draft, style: [point("friendly", "S7")] }, materials)).toThrow("not_distinct");
  });
  it("forgets what came from a deleted material", () => {
    const left = stillBacked(checkedPersonality(draft, materials), [materials[0]!]);
    expect(left.style).toEqual([]);
    expect(left.phrases).toEqual([]);
    expect(left.facts).toHaveLength(1);
  });
  it("says what is missing", () => {
    expect(missingMaterials(materials)).toEqual(["own_words", "more_text"]);
    expect(missingMaterials([])).toEqual(["own_words", "biography", "more_text"]);
    expect(missingMaterials([m("x", "biography", "b".repeat(700)), m("y", "own_words", "a\n".repeat(8))])).toEqual([]);
  });
  it("never starts with another creator's materials, or too few", async () => {
    await expect(buildPersonality({ creatorId: "b", name: "B", materials })).rejects.toThrow("foreign_material");
    await expect(buildPersonality({ creatorId: "a", name: "A", materials })).rejects.toThrow("need_material");
  });
});

describe("appearance and voice use one creator's own identity only", () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const answers: (() => Response)[] = [];
  const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  beforeEach(() => {
    calls.length = answers.length = 0;
    for (const [k, v] of Object.entries({ FAL_KEY: "f", ELEVENLABS_API_KEY: "e", PYANNOTE_API_KEY: "p", ELEVENLABS_TTS_MODEL: "tts", ELEVENLABS_TTS_MODEL_VI: "tts-vi" })) vi.stubEnv(k, v);
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url instanceof Request ? url.url : url), init });
      const next = answers.shift();
      if (!next) throw new Error(`unexpected call: ${url}`);
      return next();
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("speaks with the ready-made sample voice only outside production", async () => {
    answers.push(() => new Response(new Uint8Array([7])));
    expect(await speakSample("Good morning")).toEqual(new Uint8Array([7]));
    expect(calls[0]!.url).toContain(SAMPLE_VOICE);
    vi.stubEnv("NODE_ENV", "production");
    await expect(speakSample("Good morning")).rejects.toThrow("no_identity");
    expect(calls).toHaveLength(1);
  });

  it("opens calls with the fixed AI notice in the neutral voice", async () => {
    for (const [lang, model] of [["en", "tts"], ["ko", "tts"], ["vi", "tts-vi"]] as const) {
      answers.push(() => new Response(new Uint8Array([7])));
      await speakCallNotice("Mina", lang);
      expect(calls.at(-1)!.url).toContain(NOTICE_VOICE);
      expect(JSON.parse(String(calls.at(-1)!.init!.body)).text).toMatch(/(?=.*Mina)(?=.*AI)/);
      expect(JSON.parse(String(calls.at(-1)!.init!.body)).model_id).toBe(model);
    }
    expect(NOTICE_VOICE).not.toBe(SAMPLE_VOICE);
  });

  it("trains on the creator's photos with a word of their own", async () => {
    answers.push(json({ upload_url: "https://up.test/x", file_url: "https://fal.test/photos.zip" }), () => new Response("ok"), json({ request_id: "r1", status: "IN_QUEUE" }));
    expect(await startAppearanceTraining({ creatorId: "44444444-4444-4444-4444-444444444444", zip: new Uint8Array([1]) })).toEqual({ requestId: "r1" });
    const sent = JSON.parse(String(calls.at(-1)!.init!.body));
    expect(calls.at(-1)!.url).toContain("flux-lora-portrait-trainer");
    expect(sent).toMatchObject({ images_data_url: "https://fal.test/photos.zip", trigger_phrase: "tmx444444444444" });
    expect(triggerWord("11111111-2222")).not.toBe(triggerWord("33333333-2222"));
  });

  it("makes a photo with that creator's model, and drops it when the safety result is missing or bad", async () => {
    const run = (flag: unknown) => {
      answers.push(json({ request_id: "r2", status: "IN_QUEUE" }), json({ status: "COMPLETED", request_id: "r2" }),
        json({ images: [{ url: "https://fal.test/out.jpg" }], has_nsfw_concepts: flag }), () => new Response(new Uint8Array([9])));
      return generatePhoto({ loraUrl: "https://fal.test/a.safetensors", trigger: "tmxa", scene: "{trigger} at a cafe" });
    };
    const r = await run([false]);
    expect(r.image).toEqual(new Uint8Array([9]));
    expect(JSON.parse(String(calls[0]!.init!.body))).toMatchObject({ loras: [{ path: "https://fal.test/a.safetensors" }], enable_safety_checker: true });
    answers.length = 0;
    await expect(run([true])).rejects.toThrow("unsafe_image");
    answers.length = 0;
    await expect(run(undefined)).rejects.toThrow("unsafe_image");
  });

  it("has no generic fallback", async () => {
    await expect(generatePhoto({ loraUrl: "", trigger: "x", scene: "{trigger}" })).rejects.toThrow("no_identity");
    expect(() => photoPrompt("a person at a cafe", "x")).toThrow();
    await expect(speak({ voiceId: "", text: "hi" })).rejects.toThrow("no_identity");
    vi.stubEnv("FAL_KEY", "");
    await expect(startAppearanceTraining({ creatorId: "a", zip: new Uint8Array() })).rejects.toThrow("provider_missing");
    expect(calls).toEqual([]);
  });

  it("clones from the creator's recordings and speaks with that voice", async () => {
    answers.push(json({ voice_id: "v1", requires_verification: false }), () => new Response(new Uint8Array([7])));
    expect(await cloneVoice({ creatorId: "a", samples: [{ bytes: new Uint8Array([1]), type: "audio/mp4", name: "1.m4a" }] })).toEqual({ voiceId: "v1" });
    expect((calls[0]!.init!.body as FormData).getAll("files")).toHaveLength(1);
    await speak({ voiceId: "v1", text: "slept 3 hours 😴" });
    expect(calls[1]!.url).toContain("/text-to-speech/v1");
    expect(JSON.parse(String(calls[1]!.init!.body)).text).toBe("slept 3 hours");
  });

  it("deletes a clone the provider flags as a protected voice", async () => {
    answers.push(json({ voice_id: "v2", requires_verification: true }), json({ status: "ok" }));
    await expect(cloneVoice({ creatorId: "a", samples: [{ bytes: new Uint8Array([1]), type: "audio/mp4", name: "1.m4a" }] })).rejects.toThrow("voice_protected");
    expect(calls[1]).toMatchObject({ init: { method: "DELETE" } });
    answers.push(json({}, 404));
    await deleteVoice("gone"); // already gone is fine
    answers.push(json({}, 500));
    await expect(deleteVoice("x")).rejects.toThrow(BuildError);
  });

  it("scores a recording by its least certain speaker", async () => {
    const slot = json({ url: "https://put.test" }), put = () => new Response("");
    const route = (u: string) => u.endsWith("/media/input") ? slot() : u === "https://put.test" ? put() : u.endsWith("/voiceprint") ? json({ jobId: "j1" })() : u.endsWith("/identify") ? json({ jobId: "j2" })()
      : u.endsWith("/jobs/j1") ? json({ status: "succeeded", output: { voiceprint: "vp" } })() : json({ status: "succeeded", output: { voiceprints: [{ confidence: { creator: 91 } }, { confidence: { creator: 12 } }] } })();
    vi.stubGlobal("fetch", async (u: string) => route(u));
    expect(await sameSpeaker(new Uint8Array([1]), new Uint8Array([2]), 1)).toBe(0.12); // someone else talks too
  });

  it("reads only what can be said", () => {
    expect(speakable("GUYS 🥐🥐 터졌어요ㅋㅋㅋㅋ 맛있어요!!")).toBe("GUYS 터졌어요 맛있어요!!");
  });
});
