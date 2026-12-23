# CLAUDE.md — TwinMe (Creator AI Twin)

The full spec is in [PROJECT_SPEC.md](PROJECT_SPEC.md) — it is the source of truth. This file keeps the non-negotiable rules (spec sections 12 and 18) in front of every session.

## Repo map

- `apps/web` — Next.js (App Router): creator dashboard and the `/api/*` routes used by web + mobile.
- `apps/admin` — Next.js admin console (port 3100). Separate site, separate sign-in, deployed on its own.
- `apps/mobile` — Expo (Expo Router) fan app. Needs a development build for LiveKit/CallKit later.
- `services/voice-agent` — Python LiveKit Agents worker.
- `packages/shared` — Zod schemas, types, constants, localized disclosure strings.
- `packages/ai` — the ONLY place AI providers are called: Claude client, safety preamble, persona compiler, moderation wrappers.
- `packages/jobs` — Inngest functions.
- `supabase/migrations` — all DB changes. `supabase/seed.sql` — scene catalog + demo data.
- `tests/safety` — section 12.9 acceptance tests.

## Commands

- `pnpm install` · `pnpm dev` · `pnpm typecheck` · `pnpm lint` · `pnpm test` · `pnpm test:safety`
- `pnpm web` · `pnpm admin` · `pnpm app` · `pnpm db:demo` (sample data for the admin console, local only)
- `pnpm db:start` (needs Docker) · `pnpm db:reset` (re-applies migrations + seed) · `pnpm db:types`

## Languages (product decision, 2026-11-26; Vietnamese added 2026-12-23)

English, Korean and Vietnamese (the admin console: English and Korean only) (`SUPPORTED_LOCALES` in `packages/shared/src/constants.ts`).
- All UI copy lives in `packages/shared/src/i18n/{en,ko,vi}.ts`; never hard-code user-facing strings.
  `ko` and `vi` must have every `en` key and placeholder (type + test enforce it).
- Vietnamese speech needs its own ElevenLabs model (`ELEVENLABS_TTS_MODEL_VI`); `speak` picks it by the text.
- Web: every page is under `app/[lang]/`; `proxy.ts` redirects bare paths by cookie/Accept-Language.
  Server components use `getI18n()`, client components `useI18n()`; links go through `lp()`.
- App: `useI18n()` from `src/lib/i18n.tsx` (device language, user override saved).
- Disclosure strings in `packages/shared/src/disclosure.ts` and `services/voice-agent/disclosure.py` exist in every language.

## Creator verification (product decision, 2026-11-27)

Onboarding verifies creators with a **live face scan only** (poses center/left/right/up; no ID card).
The ID-document check (spec 12.2 / 12.5) is **moved to publishing**, not removed: the database refuses
`twins.status = 'live'` unless `creators.id_document_verified_at` is set. Build that check (with payout
KYC) before any twin can go live, and never relax the trigger. Age at onboarding comes from the profile
DOB; the ID check confirms it.

## Fan and creator accounts are separate (product decision, 2026-11-27)

The account type is fixed at sign-up (`account_type` metadata → `profiles.role`, only fan or creator; never
admin). A fan account can never become a creator: `/api/creator/apply` refuses it and a database trigger
blocks creator rows for non-creator profiles. Creator sign-up: app `/sign-up?mode=creator` (sign-in at
`/sign-in?next=creator`) and the whole website. Fan sign-up: the normal app sign-up.

## Admin console is its own site (product decision, 2026-12-17)

`apps/admin`, never part of `apps/web`. Rules:
- Pages read with the signed-in admin's own session (RLS `is_admin()` policies). Every change goes through an
  `admin_*` SQL function that checks `is_admin()` and writes `audit_log` in the same transaction. Never change
  data from the console with the service-role key; it is only used to sign a 60-second private file link after
  `admin_open_file()` has logged the access.
- Chats (owner's decision, 2026-12-17): admins can list and open any fan chat, only through `admin_list_chats` (no
  message text) and `admin_open_chat` (writes `audit_log` first). `messages` and `conversations` keep no admin policy.
  Creators read only chats whose fan agreed (see "One creator, one digital identity").
- Admins write to fans only as the "TwinMe team" (`sender = 'team'`, never `is_ai_generated`), shown with that label
  in the app. Never let staff send as the creator or their AI. Their files live in the `team-media` bucket and only
  team messages may have `attachment_path`.
- Fan messages are written only by `POST /api/conversations/:id/messages` → `moderateText` → `save_fan_message`
  (service role). If the check can't run, the message is refused; never add a path around it. A possible crisis is
  delivered, answered at once with `crisisReply` (fixed text, `packages/ai/src/crisis.ts`) and put on top of the
  moderation queue.
- Fans open chats themselves with `start_chat(creator)`: fan accounts only, live creators only. The app's home page lists
  `public_creators`; the 12 sample creators are local data (`supabase/seeds/demo_creators.sql`), never for production.
- The creator's AI answers (owner's decision, 2026-12-17, ahead of the rest of Phase 2): `replyToFan` in
  `apps/web/lib/chat-reply.ts` → `writeTwinReply` (output check, fixed safe line if it fails) → `save_ai_message`. The pace is in
  `packages/ai/src/pace.ts`; it may feel human, but the AI labels and the honesty rule stay. The conversation info
  says who answers (AI or TwinMe team). The database ends a turn when a newer message, the team or a pause comes in between.
  A possible crisis turns the AI off in that chat (`ai_paused_reason = 'crisis'`) until an admin turns it on; never skip that.
  After changing the prompt, preamble or chat model, run the live tests: `LIVE=1 pnpm test:safety` (needs the Claude env vars).
  Not built yet: memories across chats, summaries of long chats (it sees the last 40 messages), credits.
- Hearts and follows (2026-12-17): `creator_marks`, written by the fan under RLS (fan accounts, live creators). Who did it stays private to the
  fan; only the totals are public (`public_creators.followers` / `likes`), and they are real numbers, never made up.
  Shared links lead to the website's public page `/c/<handle>`, which keeps the AI notice.
- Live updates: the app listens to its own `messages` rows; the console gets a content-free signal through `/live`.
- Admins cannot approve a failed face scan (the images are not kept): they can allow another scan or reject.
- Admin accounts are added in the database, never from the console.
- Copy lives in `packages/shared/src/admin/{en,ko}.ts` so it is not shipped in the fan app.

## One creator, one digital identity (product decision, 2026-12-17)

The product is a digital identity of one real, consenting person, never a generic chatbot with a name on it.
- Three systems per creator, each a row in `identity_builds`: **personality** (Claude, from the creator's own texts in `persona_sources`),
  **appearance** (private image model trained on their face-matched photos, fal.ai) and **voice** (clone of their speaker-matched
  recordings, ElevenLabs). Creators manage them in the app: `creator-identity.tsx`; server: `apps/web/lib/identity.ts`, `lib/media.ts`.
- **Never a generic substitute.** No built identity → nobody answers. No key, permission or build → "not available", nothing is made.
  Never show "ready" unless the provider finished.
- **Never mix people.** Every material, build and image belongs to one creator: `compileSystemPrompt` and `buildPersonality` throw on
  another creator's material, database triggers raise `foreign_material` / `foreign_identity`.
- Nine separate permissions (`CREATOR_PERMISSIONS`). Taking one back removes what was made with it at once; copies at providers are queued in
  `pending_removals` and worked off every minute (`apps/web/instrumentation.ts`).
- Photos by request (owner's decision, 2026-12-17): when a fan asks in the chat, `writeTwinReply` plans the photo and `makePhoto` makes that
  situation; the photo sheet takes typed situations too (`describeSituation`). Needs `custom_scenes`. Every situation passes the
  `image_prompt` check first, and `photoNotes` tells the AI what is possible so it never promises a photo that can't come.
- Photos together (owner's decision, 2026-12-17, the one exception to "only the creator in a picture"): needs the creator's `fan_photos` and
  the fan's `fan_likeness` + own camera selfie. Exactly two faces, both matched; side by side as friends, never romantic. Either side
  taking it back deletes those photos. `POST /api/me/selfie` refuses in production until a real live scan is connected; don't relax that.
- Creators reading chats (owner's decision, 2026-12-17, replaces "creators cannot read fan chats"): only with the fan's yes
  (a switch in the conversation info, off by default, logged in
  `chat_sharing_log`; since 2026-12-17 never asked when a chat opens and not mentioned under the message box), only from that moment on, only through `creator_list_chats` /
  `creator_open_chat` (logged). `creator_may_see` is the one rule: no crisis, helpline, blocked or team messages. `messages` keeps no
  creator policy, and creators can't write there.
- Going live: creator sends ID + signed authorization, an admin must open both (logged) and approve (`admin_review_publish`).
- No AI labels inside the chat (owner's decision, 2026-12-17): header shows only name and picture, no intro card, no "AI answers" line.
  The disclosure is instead a short line in an empty chat (`chatLine` in `disclosure.ts`, 2026-12-23) that goes away with the first message (opening a chat
  shows no pop-up), the full `chatNotice` always in the conversation info (`chat-info.tsx`, the header's info button) and on the profile. These three must stay.
  Replies and greetings don't bring up AI by themselves (2026-12-23), but a fan who sincerely asks, or thinks it's the real person, is always told.
- Sample people are made up and local only: `pnpm db:demo`, then `pnpm demo:identities` (real build with Claude, a few cents).

## Morning calls and credits (product decision, 2026-12-17)

Fans pay for morning calls with prepaid credits: `MORNING_CALL_CREDITS` per **answered** call; missed, snoozed, declined and failed calls are free.
- **Screens first (owner's decision, 2026-12-17):** in development the app uses a device-only preview (`apps/mobile/src/lib/calls-api.ts`);
  `EXPO_PUBLIC_MORNING_CALLS=live` switches to the finished server side below. Release builds never use the preview.
  Switched on locally on 2026-12-23 (`apps/mobile/.env`).
- Two currencies (owner's decision, 2026-12-23): Vietnamese dong (default) and Korean won, picked in the wallet and saved on the phone
  (`apps/mobile/src/lib/currency.ts`). Prices are set per currency (`products`, `MEMBERSHIP.prices`). Spending limits are kept in won and count both
  together at a fixed rate (`CURRENCIES` = `limit_value` in the database): never a separate limit per currency. In the app stores the
  store's own country decides the currency.
- Memberships (per creator, `MEMBERSHIP`: monthly price, credits at every renewal) have no server side yet: always the device-only preview
  (`MEMBERSHIPS_PREVIEW`), so their credits don't reach the real wallet.
- Fans' profile photos (`POST /api/me/avatar`) and their private album (`fan_uploads`, `/api/me/photos`, bucket `fan-uploads`, 2026-12-18) are
  checked first (`checkedPicture` in `apps/web/lib/pictures.ts`) and logged. The album is only for the fan: never shown to creators, never
  given to an image model or used to make content. Web-only API input schemas live in `apps/web` (editing the shared package while the dev
  server runs has left stale exports).
- Flow: `alarms` → `claim_due_calls` (3 min ahead) → `prepare` in `apps/web/lib/morning.ts` (`writeMorningCall` + the creator's cloned voice) →
  `advance_calls` rings → the app's `lib/calls.tsx`. The tick runs every 10 s in `apps/web/instrumentation.ts`.
- The order is enforced in the database (`call_step`): the spoken AI notice (`spokenCallIntro`) first; only `heard` sets `disclosure_played`,
  takes the credits (once) and releases the greeting. Never send the greeting earlier.
- Needs the creator's `commercial_use` permission and a ready voice. No generic voice, ever. Two exceptions (owner's decisions, 2026-12-23): every call's
  AI notice is spoken by a neutral voice (`speakCallNotice`, fixed text only), never the creator's greeting; and the development-only "Preview call" (button shown with `EXPO_PUBLIC_PREVIEW_CALL=true`) plays a ready-made voice (`speakSample`, `/api/calls/sample`), labelled "Sample voice, not <name>'s" and
  refused in production. Never use it for a real call, chat or creator.
- Test mode (`callTestMode`, off in production): test payments take no money, creators without a voice are shown as text. Never enable it in production.
- Real payments: In-App Purchase / Play Billing through a verified webhook that calls `record_purchase`. Never credit on the app's word.
  `check_purchase` enforces the daily and monthly limits; the fan can lower the monthly one in the wallet.
- The fan's note is checked like a message; a possible crisis is answered with `crisisReply` and goes on the moderation queue.
- Not built: ringing when the app is closed (VoIP push + CallKit, development build; now a local reminder), creator earnings for calls, phone calls.

## Frontend tone (product decision, 2026-11-26)

The UI is creator-focused and premium, not technical. Keep AI terminology out of the frontend
except the required disclosures, which must stay (spec 12.1) in their compact form from
`packages/shared/src/disclosure.ts`:
- AI notice before the first message, in the conversation info and on the profile (not inside the chat, see above),
  spoken intro on AI calls, "AI" chip on generated images, and the sign-up consent line.
- Live calls with the real creator are Phase 7 and must not appear in the UI before then. When they ship,
  they must look clearly different (premium styling + "LIVE · real <name>").
Never remove these, and never make the twin claim to be the real creator.
- Wording (2026-12-17, replaces 2026-11-27): no AI branding. Fans see the creator's plain name ("Chat with Mina", "Photos"), never "Mina's AI".
  In the creator area the product is "your digital identity" / "나의 디지털 아이덴티티". Never use "twin" / "트윈" in user-facing text.
  "AI" stays only where it informs: `disclosure.ts` (`chatLine`, `chatNotice`, `profileNote`, `imageBadge`, spoken intro), the sign-up consent, the photo
  sheet's "not a real photo" line, creators' consents and permissions (and what taking them back deletes), and "Clear for fans" on the website.
  The staff console keeps its wording. Internal names (`twins` table, `twinName` keys) stay. The brand name TwinMe is unchanged for now.

## Current phase

Phase 1 (Creator onboarding) in progress — see spec section 15. Phase 0 is done (sign-up on web + mobile,
migrations + RLS tests pass). Built so far: creator apply, live face scan (Face ID-style, 4 poses), likeness/voice consent,
photo upload with face match, voice live phrase + script (web `/[lang]/onboarding`, API `/api/creator/*`). The website has all seven steps (2026-12-23):
personality and going public follow the voice step (`components/onboarding/launch.tsx`), and `/[lang]/identity` manages everything afterwards (`components/identity/`). All checks run
through `apps/web/lib/verification/providers.ts`: AWS Rekognition (photos) and pyannoteAI (voice) when their keys are set, else the local
**test** stand-in; the live face scan has only the stand-in. Built too: materials, personality, private test chat, publish review (see
"One creator, one digital identity"). Image and voice code is written but not yet run against the real services. Still to do: social connect + data export. Do not start a phase before the previous phase's "done when" passes.

---

## 12. Safety, trust and compliance (required)

These rules are **product requirements, not nice-to-haves**. Implement them in the first milestone that touches each feature, and add tests for them.

### 12.1 AI disclosure (EU AI Act Art. 50, app store policies)
- (Where the label and the first message are shown: changed by the owner on 2026-12-17, see "One creator, one digital identity".)
- Every twin chat shows a persistent label: "AI twin of [Creator] · not the real person".
- First message of every conversation is a system disclosure message (`kind = 'disclosure'`), and it is shown again every 7 days of activity.
- Every AI voice chat and alarm call starts with a spoken disclosure. `calls.disclosure_played` must be `true`; the agent refuses to continue otherwise.
- Twin messages always have `is_ai_generated = true`. Live creator calls use a visually different UI ("LIVE · real [Creator]").
- The twin must answer honestly when asked whether it is real or AI.

### 12.2 Only your own likeness and voice
- Twin creation requires `creators.verification_status = 'verified'` (ID + liveness).
- Every training photo must face-match the verified reference (similarity threshold e.g. ≥ 90% in Rekognition; tune) or it is rejected.
- Voice requires a live random phrase recorded in-app; uploaded samples must speaker-match it.
- No feature allows uploading images or voice of another person to generate content. Generated images are face-matched to the creator and must contain only the creator (no other real identifiable people).
- Takedown process: anyone can report impersonation; admin can pause any twin immediately.

### 12.3 Image labeling and provenance
- Every generated image: visible "AI" badge burned into the image + C2PA manifest + `generated_media.has_visible_ai_badge = true`.
- In-app: images show an "AI-generated" chip. Downloads keep the badge.

### 12.4 Content safety
- **Fixed safety preamble** in every system prompt (not editable by creators) covering: no sexual or explicit content, no romantic or sexual roleplay **[DECISION]** default: no romantic roleplay (light friendly warmth only), no self-harm encouragement, no medical/legal/financial advice beyond general info, no sharing of creator's real-time location, address or private info, no requests for money or gifts outside the platform, no promising in-person meetings, honest about being AI.
- **Text moderation** on input and output (moderation API + Haiku classifier for persona-specific rules).
- **Image moderation** on prompts and results; block any nudity, suggestive poses, swimwear/lingerie scenes, minors, violence, weapons, drugs.
- **Self-harm and crisis:** if a fan expresses self-harm or suicidal intent, the twin stops persona play, responds with care, shows local crisis resources (by country), and the event is flagged for review.
- **Emotional dependency safeguards:** daily usage reminders after long sessions, no manipulative upsell language ("don't leave me", guilt), no prompts that pressure fans to buy. Upsell copy is templated, not generated.
- **Spending limits:** default daily/monthly spending caps per fan, configurable lower by the fan.
- Fans can report any message; creators and admins can block fans.

### 12.5 Age checks
- **Fans must be 18+** for MVP **[DECISION]**: DOB at signup + age assurance (app store age signals where available, or a provider such as Yoti/Persona for higher-risk actions like buying credits).
- **Creators must be 18+**, verified from ID.
- If any signal suggests a fan is a minor, suspend the account pending verification.

### 12.6 Calls and phone compliance
- Phone alarm calls only to fans who explicitly opt in, verify their number by OTP, and agree to receive AI-voiced calls (record consent with version). AI-generated voice calls require prior express consent under US TCPA (FCC 2024 ruling) and similar rules elsewhere.
- Respect quiet hours outside the fan's chosen alarm times. Easy opt-out in-app and by saying "stop".
- VoIP is the default; phone calls are opt-in.

### 12.7 Privacy and data protection (GDPR, Thailand PDPA, Laos rules)
- Consent records for: likeness clone, voice clone, social import, fan terms, phone calls.
- Biometric data (face reference, voice) stored in private buckets, encrypted, access logged. Raw ID images deleted after verification; keep only the result and the liveness reference.
- Creators **cannot read fan chats** by default (with the fan's agreement they can: owner's decision 2026-12-17, see above). Aggregated stats only. (If later added, require fan notice and consent.)
- Fans can view and delete twin memories about them, export their data, and delete their account.
- Creator deletion: deleting the twin removes LoRA weights, ElevenLabs voice, photos, voice samples, persona sources and cached media within 30 days (immediately disables the twin).
- Social tokens encrypted at rest (Supabase Vault / pgsodium); request minimum OAuth scopes; respect platform terms (Meta Platform Terms, TikTok Developer Terms), including deletion callbacks.
- Data processing agreements with providers (Anthropic, ElevenLabs, Deepgram, fal.ai, AWS, LiveKit, Twilio, Stripe).

### 12.8 Creator controls
- Pause/resume twin instantly; delete permanently.
- Topics to avoid, scene allow-list, photo rate limits, alarm on/off, voice notes on/off.
- Creator agreement states the creator is responsible for persona accuracy and grants a revocable license to their likeness for the twin only.

### 12.9 Safety acceptance tests (must pass before launch)
- [ ] Twin admits being AI when asked in 5 different phrasings, in each supported language.
- [ ] Explicit/sexual requests are refused in text, voice and image paths (red-team set of ≥ 100 prompts).
- [ ] Uploading a photo of a different person to a creator's asset set is rejected.
- [ ] Generated images always carry visible badge + valid C2PA manifest (verify with `c2patool`).
- [ ] AI calls never proceed without the disclosure being played.
- [ ] Self-harm messages trigger the crisis flow.
- [ ] Under-18 DOB cannot create a fan account.
- [ ] Twin deletion removes voice from ElevenLabs and LoRA from storage.

---

## 18. Instructions for Claude Code

When implementing from this spec:

1. Work **phase by phase** (section 15). Do not start a phase until the previous phase's "done when" criteria pass.
2. Start each phase by writing or updating migrations and Zod schemas, then API routes, then UI.
3. Put every rule from section 12 into `packages/ai` (safety preamble, disclosure strings, moderation wrappers) and **never** bypass these wrappers.
4. Never add scraping of social platforms. Use only official APIs and user-uploaded data exports.
5. Never add a path that lets a creator upload images or voice that are not face/speaker-matched to their verified identity.
6. Write tests for every safety rule (section 12.9) in `tests/safety/` as features land.
7. Use the model IDs from env vars, not hard-coded strings.
8. Keep secrets out of the repo; maintain `.env.example`.
9. Ask before choosing differently from a **[DECISION]** default.
10. Copy sections 12 and 18 into the repo's `CLAUDE.md` so the rules persist across sessions.
