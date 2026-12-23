import { z } from "zod";
import { type Currency, CONSENT_TYPES, CREATOR_CATEGORIES, MATERIAL_KINDS, MIN_AGE, SUPPORTED_LOCALES, MONTHLY_SPENDING_MAX } from "./constants";

// ---------- errors (spec 8: { error: { code, message } }) ----------
export const ApiError = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof ApiError>;

// ---------- helpers ----------
export function ageOn(dob: Date, today = new Date()): number {
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const m = today.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

export const IsoDate = z.iso.date();
export const Timezone = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: "Invalid IANA timezone" },
);

// ---------- 8.1 auth & profile ----------
export const AdultDateOfBirth = IsoDate.refine((d) => ageOn(new Date(d)) >= MIN_AGE, {
  message: `You must be ${MIN_AGE} or older`,
});

/** Completes the profile after Google sign-in (no DOB from the provider). */
export const AgeVerificationInput = z.object({
  dateOfBirth: IsoDate,
  acceptedTerms: z.literal(true, { message: "Please accept the terms to continue." }),
  // A brand-new Google account started from the creator sign-up becomes a creator account.
  accountType: z.enum(["fan", "creator"]).optional(),
});

export const SignUpInput = z.object({
  email: z.email(),
  password: z.string().min(8),
  displayName: z.string().trim().min(1).max(50),
  dateOfBirth: AdultDateOfBirth,
  timezone: Timezone.default("UTC"),
  locale: z.enum(SUPPORTED_LOCALES).default("en"),
});
export type SignUpInput = z.infer<typeof SignUpInput>;

/** Sign-in only needs a password to be present; length rules apply when creating one. */
export const SignInInput = z.object({ email: z.email(), password: z.string().min(1) });

export const UpdateMeInput = z
  .object({
    displayName: z.string().trim().min(1).max(50),
    timezone: Timezone,
    locale: z.enum(SUPPORTED_LOCALES),
  })
  .partial();


export const ConsentInput = z.object({
  type: z.enum(CONSENT_TYPES),
  version: z.string().min(1),
  granted: z.boolean(),
});

// ---------- 8.2 creator ----------
export const CreatorApplyInput = z.object({
  handle: z.string().regex(/^[a-z0-9_]{3,30}$/, "3–30 chars: a-z, 0-9, _"),
  bio: z.string().max(500).optional(),
});

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;
export const AUDIO_TYPES = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg"] as const;

export const AssetUploadUrlInput = z
  .object({
    kind: z.enum(["photo", "voice_sample", "voice_live_phrase"]),
    contentType: z.string(),
    fileName: z.string().max(120).optional(),
    challengeId: z.uuid().optional(), // required for voice_live_phrase
  })
  .refine((v) => (v.kind === "photo" ? (PHOTO_TYPES as readonly string[]) : (AUDIO_TYPES as readonly string[])).includes(v.contentType), {
    message: "Unsupported file type",
    path: ["contentType"],
  })
  .refine((v) => v.kind !== "voice_live_phrase" || !!v.challengeId, {
    message: "challengeId is required for the live phrase",
    path: ["challengeId"],
  });

export const FinalizeAssetInput = z.object({
  durationSeconds: z.number().positive().max(600).optional(),
});

export const IdUploadUrlInput = z.object({ contentType: z.enum(PHOTO_TYPES), document: z.enum(["id", "authorization"]).default("id") });

export const VerificationCompleteInput = z.object({
  sessionId: z.string().min(1),
});

// ---------- 8.3 chat ----------
export const ChatStreamInput = z.object({
  conversationId: z.uuid(),
  text: z.string().trim().min(1).max(4000),
});

export const ChatStreamEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("tool"), tool: z.enum(["send_scene_photo", "send_voice_note", "suggest_live_call"]) }),
  z.object({ type: z.literal("media"), mediaId: z.uuid(), kind: z.enum(["image", "audio"]), url: z.url() }),
  z.object({ type: z.literal("done"), messageId: z.uuid() }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string() }),
]);
export type ChatStreamEvent = z.infer<typeof ChatStreamEvent>;

export const ReportInput = z.object({
  subjectType: z.enum(["message", "image", "audio", "profile"]),
  subjectId: z.uuid(),
  reason: z.string().min(1).max(100),
  details: z.string().max(2000).optional(),
});

// ---------- 8.5 alarms ----------
export const CreateAlarmInput = z.object({
  creatorHandle: z.string(),
  localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timezone: Timezone,
  daysOfWeek: z.array(z.int().min(1).max(7)).min(1).max(7),
  delivery: z.enum(["voip", "phone"]).default("voip"),
  topic: z.string().max(200).optional(),
});

// ---------- 8.6 bookings ----------
export const CreateBookingInput = z.object({
  creatorHandle: z.string(),
  startsAt: z.iso.datetime({ offset: true }),
});

// ---------- digital identity ----------
/** One thing learned about the creator, and the materials (ids) it comes from. */
const Learned = z.object({ point: z.string(), sources: z.array(z.string()).min(1) });

/** What the personality build produces. Every point is backed by the creator's own materials. */
export const Personality = z.object({
  summary: z.string(),
  traits: z.array(Learned),
  style: z.array(Learned),
  interests: z.array(Learned),
  facts: z.array(Learned),
  /** Their own expressions, word for word from the materials. */
  phrases: z.array(z.string()),
});
export type Personality = z.infer<typeof Personality>;

export const Material = z.object({
  id: z.string(),
  creator_id: z.string(),
  source: z.string(),
  title: z.string().nullable(),
  content: z.string(),
});
export type Material = z.infer<typeof Material>;

export const MaterialInput = z.object({
  kind: z.enum(MATERIAL_KINDS),
  title: z.string().trim().max(120).optional(),
  content: z.string().trim().min(1).max(20_000),
});

const Topics = z.array(z.string().trim().min(1).max(60)).max(30);
export const IdentityProfileInput = z.object({
  professionalName: z.string().trim().min(1).max(60),
  category: z.enum(CREATOR_CATEGORIES),
  languages: z.array(z.enum(SUPPORTED_LOCALES)).min(1),
  approvedTopics: Topics,
  topicsToAvoid: Topics,
}).partial();

export const PublishInput = z.object({ legalName: z.string().trim().min(2).max(120), idDocumentPath: z.string(), authorizationPath: z.string() });
export const TryChatInput = z.object({
  lang: z.enum(SUPPORTED_LOCALES).default("en"),
  lines: z.array(z.object({ sender: z.enum(["fan", "twin"]), content: z.string().trim().min(1).max(2000) })).min(1).max(40),
});
/** An approved scene, or a situation in the fan's own words. `together`: with the fan in it. */
export const PhotoRequestInput = z.object({ sceneId: z.uuid().optional(), situation: z.string().trim().min(3).max(300).optional(), together: z.boolean().default(false) })
  .refine((x) => Boolean(x.sceneId) !== Boolean(x.situation), "Choose a scene or describe one");
export type PhotoOptions = { photos: boolean; situations: boolean; together: boolean; hasSelfie: boolean; leftToday: number };
export const SelfieInput = z.object({ path: z.string().min(1).max(300) });

/** A fan's message in a chat. `lang` is the language the app is showing, for any safety reply. */
export const SendMessageInput = z.object({ text: z.string().trim().min(1).max(2000), lang: z.enum(SUPPORTED_LOCALES).optional() });

// ---------- credits and morning calls ----------
const TimeZone = z.string().max(60).refine((tz) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: tz }));
  } catch {
    return false;
  }
}, "Unknown time zone");
/** One morning call. Days: 1 Monday to 7 Sunday. */
export const AlarmInput = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM"),
  timezone: TimeZone,
  days: z.array(z.int().min(1).max(7)).min(1).max(7).refine((d) => new Set(d).size === d.length, "Each day once"),
  topic: z.string().trim().max(200).default(""),
  lang: z.enum(SUPPORTED_LOCALES),
  active: z.boolean().default(true),
});
export type AlarmInput = z.infer<typeof AlarmInput>;
export const NewAlarmInput = AlarmInput.extend({ creatorId: z.guid() });
export const CallStepInput = z.object({ step: z.enum(["intro", "heard", "snooze", "decline", "end"]) });
export const CheckoutInput = z.object({ productId: z.guid() });
export const SpendingLimitInput = z.object({ monthly: z.int().min(0).max(MONTHLY_SPENDING_MAX) });

export type Alarm = { id: string; creatorId: string; creatorName: string; avatarUrl: string | null; time: string; timezone: string; days: number[]; topic: string | null; active: boolean; nextAt: string };
/** `test`: this server takes no real money and shows calls of creators without a voice as text. Never in production. */
export type AlarmList = { alarms: Alarm[]; balance: number; cost: number; test: boolean; /** Only when asked for one creator. */ available?: boolean };
export type Wallet = {
  balance: number;
  cost: number;
  test: boolean;
  /** Whether anything can be bought on this server. */
  canBuy: boolean;
  /** In won, for all currencies together (`CURRENCIES`). */
  monthlyLimit: number;
  packs: { id: string; credits: number; price: number; currency: string }[];
  history: { id: string; delta: number; reason: string; at: string }[];
};
/** What the app plays next. Without a link only the words are shown (test mode). */
export type CallStep = { state: string; text?: string; url?: string | null };

export type Membership = { creatorId: string; creatorName: string; avatarUrl: string | null; since: string; renewsAt: string; canceled: boolean; /** What it is paid in. */ currency: Currency };
export type MembershipList = { memberships: Membership[]; prices: Record<Currency, number>; credits: number; test: boolean };
