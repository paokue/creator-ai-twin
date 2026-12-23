import { beforeEach, describe, expect, it, vi } from "vitest";

/** The photo pipeline with stand-in providers: what is delivered, and above all what isn't. */
const h = vi.hoisted(() => ({ rpc: vi.fn(), similar: vi.fn(), unsafe: [] as string[], uploads: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@twinme/ai", () => {
  class BuildError extends Error { constructor(public code: string, detail?: string) { super(detail ?? code); } }
  return { BuildError, IMAGE_COST_USD: 0.07, TOGETHER_COST_USD: 0.13, speak: vi.fn(),
    generatePhoto: async ({ scene }: { scene: string }) => ({ image: "alone", prompt: scene }), addFan: async () => ({ image: "both", prompt: "together" }) };
});
vi.mock("./identity", () => ({ missingKeys: () => [] }));
vi.mock("./provenance", () => ({ markAsAi: async (image: string) => ({ image: `${image}+marked`, manifestId: "urn:x" }) }));
vi.mock("./creator", () => ({ BUCKET_VERIFICATION: "v", downloadBytes: async (_: string, path: string) => path, removeObjects: vi.fn(),
  uploadBytes: async (_b: string, _p: string, bytes: string) => void h.uploads.push(bytes) }));
vi.mock("./verification/providers", () => ({ faceMatcher: () => ({ real: true, compare: async (a: string, b: string) => h.similar(a, b) }) }));
vi.mock("./verification/rekognition", () => ({ unsafeLabels: async () => h.unsafe }));
vi.mock("./supabase/admin", () => ({ supabaseAdmin: () => ({
  rpc: h.rpc,
  from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { reference_face_s3_key: "creator" } }) }) }) }),
  storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://link" } }) }) },
}) }));
import { makePhoto } from "./media";

const one = (similarity: number) => ({ faceCount: 1, similarity }), two = (similarity: number) => ({ faceCount: 2, similarity });
const called = (name: string) => h.rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1]);
let faces: Record<string, { faceCount: number; similarity: number }>;
beforeEach(() => {
  h.rpc.mockReset().mockImplementation(async (name: string) => ({ error: null, data: name === "request_photo"
    ? [{ media_id: "m", lora_url: "l", trigger_word: "t", scene_prompt: "s", selfie_path: "fan" }] : true }));
  h.unsafe = []; h.uploads = [];
  faces = { "creator>alone": one(97), "creator>fan": one(5), "creator>both": two(96), "fan>both": two(94) };
  h.similar.mockImplementation((a: string, b: string) => faces[`${a}>${b}`]);
});

describe("makePhoto", () => {
  it("makes the situation the fan asked for, marked as AI", async () => {
    expect(await makePhoto("f", "c", { situation: "on a rooftop", together: false })).toEqual({ id: "m", url: "https://link" });
    expect(called("request_photo")[0]).toMatchObject({ p_situation: "on a rooftop", p_together: false });
    expect(h.uploads).toEqual(["alone+marked"]);
    expect(called("finish_media")[0]).toMatchObject({ p_similarity: 97, p_manifest: "urn:x" });
  });
  it("puts the fan in it and records both faces", async () => {
    await makePhoto("f", "c", { situation: "x", together: true });
    expect(h.uploads).toEqual(["both+marked"]);
    expect(called("finish_media")[0]).toMatchObject({ p_similarity: 96, p_fan_similarity: 94, p_cost: 0.13 });
  });
  it.each([
    ["it doesn't look like the creator", () => (faces["creator>alone"] = one(60)), "not_the_creator"],
    ["the selfie is a picture of the creator", () => (faces["creator>fan"] = one(95)), "selfie_not_you"],
    ["the fan isn't recognisable", () => (faces["fan>both"] = two(50)), "not_both"],
    ["a third person is in it", () => (faces["creator>both"] = { faceCount: 3, similarity: 96 }), "not_both"],
    ["something unsafe is in it", () => (h.unsafe = ["Swimwear"]), "unsafe_image"],
  ])("delivers nothing when %s", async (_, change, code) => {
    change();
    await expect(makePhoto("f", "c", { situation: "x", together: true })).rejects.toMatchObject({ code });
    expect(h.uploads).toEqual([]);
    expect(called("fail_media")).toHaveLength(1);
  });
});
