import type { Locale } from "./constants";

/**
 * Fan-facing disclosure copy (spec 12.1). Kept short and warm so the experience
 * stays creator-focused, but these lines are REQUIRED and must not be removed:
 * - chatLine: the short line in an empty chat, before the first message (owner's decision, 2026-12-23)
 * - chatNotice: the full explanation, always in the conversation info (2026-12-17: no AI labels inside the chat itself)
 * - profileNote: on the creator's profile and the shared web profile (small, under "About")
 * - spokenCallIntro: first words of every AI voice chat and alarm call, in a neutral voice that is not the creator's
 * - imageBadge: chip on every generated photo
 * - liveCallBadge: marks calls with the real creator (Phase 7, not shown in the UI yet)
 * Fixed templates: never generated, never editable by creators, every locale has every key.
 */
export const DISCLOSURE = {
  en: {
    chatLine: (creator: string) => `${creator}'s digital version · replies by AI`,
    chatNotice: (creator: string) => `This is an authorized digital version of ${creator}. Messages are written by AI, based on ${creator}'s own words. ${creator} doesn't write them personally.`,
    profileNote: (creator: string) => `Authorized digital version of ${creator}. Chats, photos and voice are made with AI, not by ${creator} personally.`,
    spokenCallIntro: (creator: string) => `TwinMe AI call, inspired by ${creator}.`,
    liveCallBadge: (creator: string) => `LIVE · real ${creator}`,
    imageBadge: "AI",
  },
  ko: {
    chatLine: (creator: string) => `${creator}의 디지털 버전 · AI가 답장해요`,
    chatNotice: (creator: string) => `${creator} 본인이 허락한 디지털 버전이에요. 메시지는 ${creator} 본인의 말을 바탕으로 AI가 작성하며, 본인이 직접 쓰는 메시지가 아니에요.`,
    profileNote: (creator: string) => `${creator} 본인이 허락한 디지털 버전이에요. 채팅, 사진, 음성은 AI로 만들어지며 본인이 직접 하는 것이 아니에요.`,
    spokenCallIntro: (creator: string) => `${creator}에게서 영감을 받은 TwinMe AI 전화예요.`,
    liveCallBadge: (creator: string) => `LIVE · 진짜 ${creator}`,
    imageBadge: "AI",
  },
  vi: {
    chatLine: (creator: string) => `Phiên bản số của ${creator} · AI trả lời`,
    chatNotice: (creator: string) => `Đây là phiên bản số được ${creator} cho phép. Tin nhắn do AI viết, dựa trên chính lời của ${creator}. ${creator} không tự viết những tin nhắn này.`,
    profileNote: (creator: string) => `Phiên bản số được ${creator} cho phép. Trò chuyện, ảnh và giọng nói do AI tạo ra, không phải do ${creator} tự làm.`,
    spokenCallIntro: (creator: string) => `Cuộc gọi AI của TwinMe, lấy cảm hứng từ ${creator}.`,
    liveCallBadge: (creator: string) => `LIVE · ${creator} thật`,
    imageBadge: "AI",
  },
} as const satisfies Record<Locale, Record<string, unknown>>;

export function disclosureFor(locale: string) {
  return DISCLOSURE[(locale in DISCLOSURE ? locale : "en") as Locale];
}
