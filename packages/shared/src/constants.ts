export const MIN_AGE = 18;
export const DEFAULT_COMMISSION_BPS = 2000; // 20% platform fee (spec 17 #10)
export const DEFAULT_FREE_MESSAGES = 10;
export const DISCLOSURE_REPEAT_DAYS = 7; // spec 12.1
export const MIN_TRAINING_PHOTOS = 15;
export const MAX_TRAINING_PHOTOS = 30;
export const FACE_MATCH_THRESHOLD = 90; // Rekognition similarity %, tune (spec 12.2)
export const DEFAULT_PHOTOS_PER_FAN_PER_DAY = 3;
export const BOOKING_HOLD_MINUTES = 10;
export const ALARM_NO_ANSWER_SECONDS = 45;
export const SUPPORTED_LOCALES = ["en", "ko", "vi"] as const;
export const DEFAULT_LOCALE = "en";
export type Locale = (typeof SUPPORTED_LOCALES)[number];
/** For dates, numbers and money. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-US", ko: "ko-KR", vi: "vi-VN" };

export const USER_ROLES = ["fan", "creator", "admin"] as const;
export const TWIN_STATUSES = ["draft", "training", "review", "live", "paused", "deleted"] as const;
export const CONSENT_TYPES = [
  "likeness_clone",
  "voice_clone",
  "social_import",
  "fan_terms",
  "ai_disclosure",
  "phone_calls",
  "marketing",
  "ai_personality",
  "image_generation",
  "commercial_use",
  "promotional_use",
  "training_storage",
  "custom_scenes",
  "fan_photos",
  "fan_likeness",
] as const;

/** What a creator allows, each on its own and revocable. The database decides what every one of them unlocks. */
export const CREATOR_PERMISSIONS = [
  "training_storage",
  "ai_personality",
  "likeness_clone",
  "image_generation",
  "custom_scenes",
  "fan_photos",
  "voice_clone",
  "commercial_use",
  "promotional_use",
] as const;
export type CreatorPermission = (typeof CREATOR_PERMISSIONS)[number];

export const IDENTITY_SYSTEMS = ["personality", "appearance", "voice"] as const;
export type IdentitySystem = (typeof IDENTITY_SYSTEMS)[number];
/** Same rule as identity_allowed() in the database. */
export const SYSTEM_PERMISSIONS: Record<IdentitySystem, readonly CreatorPermission[]> = {
  personality: ["training_storage", "ai_personality"],
  appearance: ["training_storage", "likeness_clone", "image_generation"],
  voice: ["training_storage", "voice_clone"],
};

export const MATERIAL_KINDS = ["biography", "own_words", "interview", "preference", "fact"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];
export const CREATOR_CATEGORIES = ["music", "acting", "sports", "comedy", "beauty", "food", "lifestyle", "gaming", "education", "art"] as const;
/** Below this there is nothing to learn a person from, so no personality is built. */
export const MIN_OWN_WORDS = 8; // real messages or captions, one per line
export const MIN_MATERIAL_CHARS = 600;
export const MAX_MATERIAL_CHARS = 60_000; // all of it goes into every conversation
export const DEFAULT_VOICE_PER_FAN_PER_DAY = 30;

/** The text a fan agrees to before a creator can read their chat (chat_sharing_log). */
export const CHAT_SHARING_VERSION = "2026-12-17-b";

/** Current consent text versions. Bump when the legal text changes. */
export const CONSENT_VERSIONS = {
  fan_terms: "2026-11-26",
  ai_disclosure: "2026-11-26",
  likeness_clone: "2026-11-26",
  voice_clone: "2026-11-26",
  social_import: "2026-11-26",
  phone_calls: "2026-11-26",
  marketing: "2026-11-26",
  ai_personality: "2026-12-17",
  image_generation: "2026-12-17",
  commercial_use: "2026-12-17",
  promotional_use: "2026-12-17",
  training_storage: "2026-12-17",
  custom_scenes: "2026-12-17",
  fan_photos: "2026-12-17",
  fan_likeness: "2026-12-17",
} as const;

// ---------- contact ----------
/** Shown in the help center. An empty value is hidden: fill in only real details that somebody answers. */
export const SUPPORT_CONTACT: { email: string; phone: string; address: string } = { email: "", phone: "", address: "" };

// ---------- credits and morning calls ----------
/** Taken only when the fan answered. Starting price, the owner can change it here. */
export const MORNING_CALL_CREDITS = 10;
/**
 * Money in the app (owner's decision, 2026-12-23). `perWon` is a fixed rate that only turns the spending limits, kept in won,
 * into this currency; prices are set per currency. Same rate as `limit_value` in the database.
 */
export const CURRENCIES = { VND: { perWon: 20 }, KRW: { perWon: 1 } } as const;
export type Currency = keyof typeof CURRENCIES;
export const DEFAULT_CURRENCY: Currency = "VND";
/** Spending limits per fan in KRW, for all currencies together (spec 12.4). A fan can choose a lower monthly one. */
export const DAILY_SPENDING_MAX = 50_000;
export const MONTHLY_SPENDING_MAX = 200_000;
export const MONTHLY_SPENDING_CHOICES = [10_000, 30_000, 50_000, 100_000, MONTHLY_SPENDING_MAX] as const;
/** Monthly membership with one creator (starting values, the owner can change them). Credits arrive at every renewal. */
export const MEMBERSHIP = { prices: { VND: 89_000, KRW: 4_900 } satisfies Record<Currency, number>, credits: 100 } as const;
