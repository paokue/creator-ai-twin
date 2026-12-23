/**
 * How long a reply takes, in milliseconds: like someone texting, neither instant nor slow. The typing time follows the length
 * of each message, so a long one never appears after a moment. This is only about comfort; the chat is always labelled as the creator's AI (spec 12.1).
 */
type Rng = () => number;
const between = (min: number, max: number, rng: Rng) => min + (max - min) * rng();

/** Before the message is seen. Longer when the chat was quiet, as if picking up the phone. */
export function noticeMs(fanText: string, quietForMs: number, rng: Rng = Math.random): number {
  const pickUp = quietForMs > 10 * 60_000 ? between(3_500, 8_000, rng) : between(1_500, 3_500, rng);
  return Math.round(pickUp + Math.min(fanText.length * 20, 2_500));
}

/** Between reading and starting to type, and between two messages in a row. */
export const pauseMs = (rng: Rng = Math.random) => Math.round(between(600, 1_600, rng));

const KEYS_PER_SECOND = 7; // a quick phone typist
/** Only for unusually long messages (over about 150 letters); the prompt asks for shorter ones. */
const MAX_TYPING_MS = 22_000;

/** Typing one message, in proportion to its length. Korean syllables take about two keys each. */
export function typingMs(text: string, rng: Rng = Math.random): number {
  const keys = [...text].reduce((n, c) => n + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(c) ? 2 : 1), 0);
  return Math.round(Math.min(Math.max((keys / KEYS_PER_SECOND) * 1000, 1_200), MAX_TYPING_MS) * between(0.92, 1.08, rng));
}
