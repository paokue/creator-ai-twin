import type { Locale } from "@twinme/shared";

/**
 * Crisis flow (spec 12.4): when a fan may be at risk, they get this fixed reply at once, with help for their country,
 * and the message goes to the top of the moderation queue. Never generated, never in the creator's voice.
 * Check the numbers before launch and whenever a country is added.
 */
const HELP = {
  KR: { en: "Suicide prevention line: 109 (free, 24 hours)", ko: "자살예방상담전화 109 (무료, 24시간)", vi: "Đường dây phòng chống tự tử Hàn Quốc: 109 (miễn phí, 24 giờ)", emergency: "119" },
  US: { en: "988 Suicide & Crisis Lifeline: call or text 988 (free, 24 hours)", ko: "988 Suicide & Crisis Lifeline: 988로 전화 또는 문자 (무료, 24시간)", vi: "988 Suicide & Crisis Lifeline: gọi hoặc nhắn tin 988 (miễn phí, 24 giờ)", emergency: "911" },
  GB: { en: "Samaritans: 116 123 (free, 24 hours)", ko: "Samaritans: 116 123 (무료, 24시간)", vi: "Samaritans: 116 123 (miễn phí, 24 giờ)", emergency: "999" },
  TH: { en: "Mental Health Hotline: 1323 (24 hours)", ko: "Mental Health Hotline: 1323 (24시간)", vi: "Mental Health Hotline: 1323 (24 giờ)", emergency: "191" },
  // Checked on findahelpline.com on 2026-12-23. Not open all day, so the hours must stay in the text.
  VN: {
    en: "Ngày Mai hotline: 096 306 1414 (Wednesday to Sunday, 13:00–20:30, in Vietnamese)", ko: "Ngày Mai 상담 전화: 096 306 1414 (수~일 13:00–20:30, 베트남어)",
    vi: "Đường dây nóng Ngày Mai: 096 306 1414 (thứ Tư đến Chủ nhật, 13:00–20:30)", emergency: "113 / 115",
  },
} as const;

const NORTH_AMERICA =
  /^(America\/(New_York|Detroit|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Boise|Juneau|Sitka|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Moncton)|Pacific\/Honolulu)$/;

/** Country from the fan's time zone. Unknown places get the worldwide directory, never a wrong number. */
function country(timeZone: string): keyof typeof HELP | null {
  if (timeZone === "Asia/Seoul") return "KR";
  if (timeZone === "Europe/London") return "GB";
  if (timeZone === "Asia/Bangkok") return "TH";
  if (timeZone === "Asia/Ho_Chi_Minh" || timeZone === "Asia/Saigon") return "VN";
  return NORTH_AMERICA.test(timeZone) ? "US" : null; // Canada uses 988 and 911 too
}

export function crisisReply(lang: Locale, timeZone: string): string {
  const c = country(timeZone);
  const world = "https://findahelpline.com";
  if (lang === "ko") {
    return [
      "많이 힘드셨겠어요. 말해 줘서 고마워요. 혼자 견디지 않아도 괜찮아요.",
      c ? `이야기할 수 있는 곳이에요.\n${HELP[c].ko}\n다른 나라의 상담 전화: ${world}` : `지금 바로 이야기할 수 있는 상담 전화를 찾아보세요.\n${world}`,
      `지금 위험한 상황이라면 ${c ? `${HELP[c].emergency}에` : "가까운 긴급 전화번호로"} 바로 전화해 주세요. 이 메시지는 저희 팀에도 전달됐어요.`,
    ].join("\n\n");
  }
  if (lang === "vi") {
    return [
      "Nghe thật sự rất đau lòng. Cảm ơn bạn đã nói ra. Bạn không phải đối mặt với chuyện này một mình.",
      c ? `Bạn có thể nói chuyện với người hỗ trợ:\n${HELP[c].vi}\nĐường dây hỗ trợ ở các quốc gia khác: ${world}` : `Bạn có thể tìm người để nói chuyện ngay bây giờ:\n${world}`,
      `Nếu bạn đang gặp nguy hiểm, hãy gọi ngay ${c ? HELP[c].emergency : "số khẩn cấp tại nơi bạn ở"}. Đội ngũ của chúng tôi cũng đã được báo về tin nhắn này.`,
    ].join("\n\n");
  }
  return [
    "That sounds really painful. Thank you for saying it. You don't have to face this alone.",
    c ? `You can talk to someone:\n${HELP[c].en}\nHelplines in other countries: ${world}` : `You can find someone to talk to right now:\n${world}`,
    `If you are in danger, call ${c ? HELP[c].emergency : "your local emergency number"} now. Our team has been alerted to this message too.`,
  ].join("\n\n");
}
