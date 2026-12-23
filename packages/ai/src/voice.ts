import { DISCLOSURE, type Locale } from "@twinme/shared";
import { BuildError } from "./identity";

/**
 * Digital voice (spec 9.5): an ElevenLabs clone of one creator's own recordings, and speech in that voice only.
 * Also the two checks that protect it: the live phrase was really spoken (ElevenLabs Scribe), and every recording is the
 * same speaker (pyannoteAI). There is no stock-voice fallback: no clone, no voice
 * (`speakCallNotice` says only the fixed AI notice; `speakSample` is only for the labelled preview in development).
 */
const ELEVEN = "https://api.elevenlabs.io/v1";
const PYANNOTE = "https://api.pyannote.ai/v1";
export const VOICE_PROVIDER = "elevenlabs";
export const voiceProviderReady = () => Boolean(process.env.ELEVENLABS_API_KEY);
export const speakerCheckReady = () => Boolean(process.env.ELEVENLABS_API_KEY && process.env.PYANNOTE_API_KEY);

async function eleven(path: string, init: RequestInit): Promise<Response> {
  if (!voiceProviderReady()) throw new BuildError("provider_missing", "ELEVENLABS_API_KEY");
  const res = await fetch(`${ELEVEN}${path}`, { ...init, headers: { ...init.headers, "xi-api-key": process.env.ELEVENLABS_API_KEY! } });
  if (!res.ok) throw new BuildError("provider_failed", `elevenlabs ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}
const blob = (a: { bytes: Uint8Array; type: string }) => new Blob([a.bytes as BlobPart], { type: a.type });

export async function cloneVoice(input: { creatorId: string; samples: { bytes: Uint8Array; type: string; name: string }[] }): Promise<{ voiceId: string }> {
  if (input.samples.length === 0) throw new BuildError("need_material");
  const form = new FormData();
  form.set("name", `creator-${input.creatorId}`); // no real name at the provider
  for (const s of input.samples) form.append("files", blob(s), s.name);
  const v = (await (await eleven("/voices/add", { method: "POST", body: form })).json()) as { voice_id: string; requires_verification: boolean };
  // The provider thinks this may be a protected voice: don't keep or use it.
  if (v.requires_verification) {
    await deleteVoice(v.voice_id);
    throw new BuildError("voice_protected");
  }
  return { voiceId: v.voice_id };
}

/** Emoji and repeated marks are for reading, not for saying. */
export const speakable = (text: string) =>
  text.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, "").replace(/[ㅋㅎㅠㅜ]{2,}/g, "").replace(/\s+/g, " ").trim();

/** Letters only Vietnamese has, among the app's languages. */
const VIETNAMESE = /[\u0102\u0103\u0110\u0111\u01a0\u01a1\u01af\u01b0\u1ea0-\u1ef9]/;
/** The main model may not know Vietnamese (eleven_multilingual_v2 doesn't): that has its own. Never read it with the wrong one. */
function speechModel(text: string): { model_id: string; language_code?: string } {
  const [name, extra] = VIETNAMESE.test(text.normalize("NFC")) ? ["ELEVENLABS_TTS_MODEL_VI", { language_code: "vi" }] as const : ["ELEVENLABS_TTS_MODEL", {}] as const;
  const model_id = process.env[name];
  if (!model_id) throw new BuildError("provider_missing", name);
  return { model_id, ...extra };
}

export async function speak(input: { voiceId: string; text: string }): Promise<Uint8Array> {
  if (!input.voiceId) throw new BuildError("no_identity");
  const text = speakable(input.text);
  if (!/[\p{L}\p{N}]/u.test(text)) throw new BuildError("nothing_to_say");
  const speech = speechModel(text);
  const res = await eleven(`/text-to-speech/${encodeURIComponent(input.voiceId)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, ...speech }),
  });
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * The AI notice that opens every call, in a neutral voice that is nobody's on TwinMe (owner's decision, 2026-12-23).
 * It takes no text, so this voice can never say anything else.
 */
export const NOTICE_VOICE = "SAz9YHcvj6GT2YYXdXww";
export const speakCallNotice = (creator: string, lang: Locale): Promise<Uint8Array> =>
  speak({ voiceId: NOTICE_VOICE, text: DISCLOSURE[lang].spokenCallIntro(creator) });

/**
 * A ready-made ElevenLabs voice for the app's "Preview call" (owner's decision, 2026-12-23). Development only, always labelled as
 * not the creator's voice, and never used for a real call, chat or creator.
 */
export const SAMPLE_VOICE = "cgSgspJ2msm6clMCkdW9";
export async function speakSample(text: string): Promise<Uint8Array> {
  if (process.env.NODE_ENV === "production") throw new BuildError("no_identity");
  return speak({ voiceId: SAMPLE_VOICE, text });
}

export async function deleteVoice(voiceId: string): Promise<void> {
  try {
    await eleven(`/voices/${encodeURIComponent(voiceId)}`, { method: "DELETE" });
  } catch (e) {
    // Already gone is what we want.
    if (!/elevenlabs 404|voice_not_found|voice_does_not_exist/.test(String(e))) throw e;
  }
}

export async function transcribeSpeech(audio: Uint8Array, type: string, language: string): Promise<string> {
  const modelId = process.env.ELEVENLABS_STT_MODEL;
  if (!modelId) throw new BuildError("provider_missing", "ELEVENLABS_STT_MODEL");
  const form = new FormData();
  form.set("model_id", modelId);
  form.set("language_code", language);
  form.set("file", blob({ bytes: audio, type }), "phrase");
  return ((await (await eleven("/speech-to-text", { method: "POST", body: form })).json()) as { text: string }).text;
}

// ---------- same speaker? ----------
async function pyannote<T>(path: string, body?: unknown): Promise<T> {
  if (!process.env.PYANNOTE_API_KEY) throw new BuildError("provider_missing", "PYANNOTE_API_KEY");
  const res = await fetch(`${PYANNOTE}${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${process.env.PYANNOTE_API_KEY}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new BuildError("provider_failed", `pyannote ${res.status}`);
  return (await res.json()) as T;
}

async function shareAudio(audio: Uint8Array): Promise<string> {
  const url = `media://check/${crypto.randomUUID()}`; // the provider deletes it within 48 hours
  const slot = await pyannote<{ url: string }>("/media/input", { url });
  const put = await fetch(slot.url, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: audio as BodyInit });
  if (!put.ok) throw new BuildError("provider_failed", `pyannote upload ${put.status}`);
  return url;
}

async function job<T>(path: string, body: unknown, everyMs: number): Promise<T> {
  const { jobId } = await pyannote<{ jobId: string }>(path, body);
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, everyMs));
    const j = await pyannote<{ status: string; output?: T }>(`/jobs/${jobId}`);
    if (j.status === "succeeded" && j.output) return j.output;
    if (j.status === "failed" || j.status === "canceled") throw new BuildError("provider_failed", `pyannote job ${j.status}`);
  }
  throw new BuildError("provider_failed", "pyannote timeout");
}

/** How sure we are (0 to 1) that everyone speaking in `sample` is the person in `reference`: the least certain voice counts. */
export async function sameSpeaker(reference: Uint8Array, sample: Uint8Array, everyMs = 1500): Promise<number> {
  const [ref, other] = await Promise.all([shareAudio(reference), shareAudio(sample)]);
  const { voiceprint } = await job<{ voiceprint: string }>("/voiceprint", { url: ref }, everyMs);
  // exclusive: false, so that one person split into two voices by mistake still matches twice.
  const out = await job<{ voiceprints?: { confidence?: Record<string, number> }[] }>("/identify",
    { url: other, voiceprints: [{ label: "creator", voiceprint }], matching: { threshold: 0, exclusive: false } }, everyMs);
  const scores = (out.voiceprints ?? []).map((v) => v.confidence?.creator ?? 0);
  return scores.length ? Math.min(...scores) / 100 : 0;
}
