import { createFalClient } from "@fal-ai/client";
import { BuildError } from "./identity";

/**
 * Digital appearance (spec 9.4): a FLUX LoRA trained on one creator's own face-matched photos, and photos made with it.
 * There is no way to make a picture without a creator's trained model: no generic text-to-image fallback.
 */
const TRAINER = "fal-ai/flux-lora-portrait-trainer";
const GENERATOR = "fal-ai/flux-lora";
/** Puts a second, real person next to the creator, from pictures of both. $0.012 per megapixel in and out. */
const COMPOSER = "fal-ai/flux-2/edit";
export const IMAGE_PROVIDER = "fal";
export const imageProviderReady = () => Boolean(process.env.FAL_KEY);
/** Training costs about $0.0024 per step, a picture about $0.035 per megapixel (fal.ai, December 2026). */
const TRAINING_STEPS = 2000;
const SIZE = { width: 896, height: 1152 };
const MEGAPIXELS = Math.ceil((SIZE.width * SIZE.height) / 1_000_000);
export const IMAGE_COST_USD = 0.035 * MEGAPIXELS;
export const TOGETHER_COST_USD = IMAGE_COST_USD + 0.012 * (2 * MEGAPIXELS + 1);

const fal = () => {
  if (!imageProviderReady()) throw new BuildError("provider_missing", "FAL_KEY");
  return createFalClient({ credentials: process.env.FAL_KEY, fetch: (...a: Parameters<typeof fetch>) => fetch(...a) });
};

/** Each creator has a word of their own, so even the prompt can't mean anyone else. */
export const triggerWord = (creatorId: string) => `tmx${creatorId.replace(/-/g, "").slice(0, 12)}`;

/** Sends the photos (a zip) for training. Returns the request to follow. The upload expires by itself within a day. */
export async function startAppearanceTraining(input: { creatorId: string; zip: Uint8Array }): Promise<{ requestId: string }> {
  const client = fal();
  const url = await client.storage.upload(new Blob([input.zip as BlobPart], { type: "application/zip" }), { lifecycle: { expiresIn: "1d" } });
  const { request_id } = await client.queue.submit(TRAINER, {
    input: { images_data_url: url, trigger_phrase: triggerWord(input.creatorId), steps: TRAINING_STEPS, subject_crop: true, create_masks: true } as never,
    storageSettings: { expiresIn: "never" }, // kept until the creator takes the permission back or trains again
  });
  return { requestId: request_id };
}

export type Training = { state: "running" } | { state: "failed"; error: string } | { state: "done"; loraUrl: string };

export async function appearanceTraining(requestId: string): Promise<Training> {
  const client = fal();
  const status = await client.queue.status(TRAINER, { requestId });
  if (status.status !== "COMPLETED") return { state: "running" };
  const failed = (status as { error?: string }).error;
  if (failed) return { state: "failed", error: failed };
  const { data } = await client.queue.result(TRAINER, { requestId });
  const loraUrl = (data as { diffusers_lora_file?: { url?: string } }).diffusers_lora_file?.url;
  return loraUrl ? { state: "done", loraUrl } : { state: "failed", error: "no model in the result" };
}

/** Fixed around every scene (spec 12.4): one person, everyday, dressed. */
export function photoPrompt(scene: string, trigger: string): string {
  if (!scene.includes("{trigger}")) throw new Error("A scene must say where the creator goes");
  return `${scene.replaceAll("{trigger}", trigger)}, alone, nobody else in the picture, fully dressed, natural look`;
}

export async function generatePhoto(input: { loraUrl: string; trigger: string; scene: string }): Promise<{ image: Uint8Array; prompt: string }> {
  if (!input.loraUrl || !input.trigger) throw new BuildError("no_identity");
  const prompt = photoPrompt(input.scene, input.trigger);
  const { data } = await fal().subscribe(GENERATOR, {
    input: { prompt, loras: [{ path: input.loraUrl, scale: 1 }], image_size: SIZE, num_images: 1, enable_safety_checker: true, output_format: "jpeg" },
    storageSettings: { expiresIn: "1h" },
  });
  return { image: await safeImage(data), prompt };
}

/** Fixed around every photo together: two friends, dressed, nothing romantic. */
export const togetherPrompt = (scene: string) =>
  `The person from image 1 and the person from image 2 together in one natural photo, standing or sitting side by side like friends, smiling at the camera. Scene: ${scene.replaceAll("{trigger}", "the person from image 1")}. Keep both faces, hair and skin exactly as in their pictures. Exactly two people, nobody else, fully dressed, not embracing, no romance.`;

/** Takes the finished photo of the creator and adds the fan to it. Both faces must be checked afterwards. */
export async function addFan(input: { photo: Uint8Array; selfie: Uint8Array; scene: string }): Promise<{ image: Uint8Array; prompt: string }> {
  const client = fal(), prompt = togetherPrompt(input.scene);
  const image_urls = await Promise.all([input.photo, input.selfie].map((x) =>
    client.storage.upload(new Blob([x as BlobPart], { type: "image/jpeg" }), { lifecycle: { expiresIn: "1h" } })));
  try {
    const { data } = await client.subscribe(COMPOSER, {
      input: { prompt, image_urls, image_size: SIZE, num_images: 1, enable_safety_checker: true, output_format: "jpeg" } as never,
      storageSettings: { expiresIn: "1h" },
    });
    return { image: await safeImage(data), prompt };
  } finally {
    // The fan's face doesn't stay at the provider. If this fails, the link still expires within the hour.
    await Promise.all(image_urls.map((u) => deleteAppearance(u).catch(() => {})));
  }
}

async function safeImage(data: unknown): Promise<Uint8Array> {
  const out = data as { images?: { url: string }[]; has_nsfw_concepts?: boolean[] };
  // Missing safety information counts as unsafe.
  if (out.has_nsfw_concepts?.[0] !== false) throw new BuildError("unsafe_image");
  const url = out.images?.[0]?.url;
  const res = url ? await fetch(url) : null;
  if (!res?.ok) throw new BuildError("provider_failed", "no image");
  return new Uint8Array(await res.arrayBuffer());
}

/** Deletes a trained model (or any file) at the provider. */
export async function deleteAppearance(fileUrl: string): Promise<void> {
  const res = await fetch("https://rest.fal.ai/storage/files/delete", {
    method: "POST",
    headers: { authorization: `Key ${process.env.FAL_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ file_url: fileUrl }),
  });
  if (!res.ok && res.status !== 404) throw new Error(`fal delete failed (${res.status})`);
}

/** A training that is no longer wanted: stop it, or delete what it made. Throws while it is still stopping. */
export async function discardTraining(requestId: string): Promise<void> {
  const t = await appearanceTraining(requestId);
  if (t.state === "done") return deleteAppearance(t.loraUrl);
  if (t.state === "failed") return;
  await fal().queue.cancel(TRAINER, { requestId });
  throw new Error("training is being stopped");
}
