# Creator AI Twin — Project Specification

> **Audience:** this document is written to be handed to Claude Code (or any engineer) as the source of truth for building the MVP. Each section is meant to be implementable directly. Where a decision is still open, it is marked **[DECISION]** with a recommended default.

**Working name:** TwinMe (placeholder, rename freely)
**Version:** 0.1 (MVP spec)
**Target MVP timeline:** 14–16 weeks (about 3–4 months) for a small team, or longer for a solo developer

---

## Table of contents

1. Overview
2. Users and roles
3. Core features (MVP)
4. User flows
5. System architecture
6. Tech stack
7. Data model (Postgres / Supabase)
8. API and endpoints
9. AI pipelines (persona, chat, voice, images)
10. Scheduling and calls
11. Payments
12. Safety, trust and compliance (required)
13. Non-functional requirements
14. Repository layout and conventions
15. Phased milestones
16. Environment variables
17. Open decisions
18. Instructions for Claude Code

---

## 1. Overview

A creator AI twin platform. A content creator registers, verifies their identity with a face scan and liveness check, uploads photos and voice samples, and connects their social accounts (Facebook, Instagram, TikTok) through official APIs or data exports. The system builds a **persona profile** of the creator. Fans can then:

- **Chat** with the creator's AI twin in real time by text and by voice.
- **Schedule morning alarm calls**, where the system calls the fan in the creator's cloned voice.
- **Receive "what I'm doing" photos** in chat (for example, the creator at a café table with a coffee), generated from the creator's verified likeness and always labeled as AI.
- **Pay to book a real live call** with the actual creator during slots the creator publishes.

The creator earns revenue from subscriptions, message/voice credits, alarm calls and paid live calls. The platform takes a commission.

### Product principles

1. **Always honest:** fans always know when they are talking to AI and when they are talking to the real creator.
2. **Creator owns their likeness:** only the verified creator can create a twin of themselves. They can pause or delete it at any time.
3. **Safe by default:** no sexual or explicit content, strong content filters, age-gated fans.
4. **Feels personal:** per-fan memory, the creator's tone and catchphrases, fast responses.

### Out of scope for MVP

- Group chats or fan communities.
- Video (animated avatar) calls with the AI twin. Voice only for MVP.
- Scraping of any social platform. Only official APIs and user-provided data exports.
- Web app for fans (mobile only for MVP; the creator dashboard is web).

---

## 2. Users and roles

| Role | Description | App |
|---|---|---|
| **Fan** | Verified 18+ user who chats, schedules alarms and books calls. | Mobile (Expo) |
| **Creator** | Verified adult creator who owns one AI twin. | Web dashboard (Next.js) + optional mobile for live calls |
| **Admin / Trust & Safety** | Reviews flagged content, verification failures, disputes, takedowns. | Admin section of the web dashboard |

A single `auth.users` account can hold one role. A creator who also wants to be a fan of another creator uses a separate profile role flag (`profiles.role`), see the data model.

---

## 3. Core features (MVP)

### 3.1 Creator onboarding and verification
- Sign up with email/password, Google or Apple (Supabase Auth).
- Government ID + **face liveness check** (AWS Rekognition Face Liveness, FaceTec as alternative). The liveness selfie is compared to the ID photo (Rekognition `CompareFaces`) and stored as the creator's **reference face embedding**.
- Creator must be 18+ (from ID date of birth).
- Signed **likeness and voice consent** (versioned consent text stored with timestamp, IP and user agent).

### 3.2 Creator asset upload
- **Photos:** 15–30 photos, varied angles and lighting. Each uploaded photo is face-matched against the reference embedding. Photos that do not match the verified creator are rejected (prevents cloning someone else).
- **Voice:** guided recording in-app (read 10–20 prompted sentences, 1–3 minutes total). At least one sample must be recorded live in the app with a random phrase, so it cannot be someone else's pre-recorded audio. Uploaded voice files are speaker-matched to the live sample.
- **Persona questionnaire:** name used, nickname for fans, personality traits, tone, languages, catchphrases, emoji habits, topics they love, **topics to avoid**, daily routine (used for "what I'm doing" context), hard boundaries.

### 3.3 Social account connection (no scraping)
- **Instagram:** Instagram API with Instagram Login (Business/Creator accounts) to read profile, media captions, and comments the creator wrote.
- **Facebook:** Facebook Login + Pages API for Page posts the creator manages.
- **TikTok:** TikTok Login Kit + Display API (`user.info.basic`, `video.list`) for video titles/descriptions.
- **Data export upload:** creator can instead upload the official "Download your information" ZIP (Meta) or TikTok data export. The server parses only the creator's own posts, captions and comments.
- Extracted text goes through the persona builder (section 9.1). Creator reviews and approves the generated persona before the twin goes live.

### 3.4 Persona and memory
- **Persona profile:** a structured JSON document + a system prompt generated from questionnaire + social content. Editable by the creator.
- **Style examples:** a curated set of real creator captions/replies (embedded in pgvector) used as few-shot style references.
- **Per-fan memory:** facts the fan shares (name, birthday, job, pet's name, recent events) are extracted after each conversation and stored as memory items with embeddings.
- **Creator-side knowledge:** FAQ items the creator writes ("Where are you from?", "What's your favorite food?").

### 3.5 Fan chat (text)
- Real-time streaming replies from Claude.
- Twin can send voice notes (TTS in the creator's voice) and AI-generated "what I'm doing" photos.
- Persistent "AI twin" label in the chat header, plus a first-message disclosure and periodic reminders (section 12).
- Message credits or subscription gating.

### 3.6 Fan voice chat (real-time)
- In-app voice conversation with the twin using **LiveKit Agents**: STT (Deepgram) → Claude → TTS (ElevenLabs cloned voice), with barge-in (fan can interrupt).
- Spoken AI disclosure at the start of every call.
- Billed per minute from credits.

### 3.7 Morning alarm calls
- Fan sets time, days of week, timezone, and optional topic ("motivate me for my exam").
- At the scheduled time the system **calls the fan**:
  - **Primary:** in-app VoIP call (push notification → app opens a LiveKit room with the twin). iOS uses CallKit/PushKit, Android uses a high-priority FCM + full-screen intent.
  - **Optional:** real phone call via Twilio Programmable Voice or LiveKit SIP, only for fans who explicitly opt in with a verified phone number.
- The alarm greeting is personalized (fan's name, day, weather optional, memory) and pre-generated a few minutes before to cut latency, then the call continues as a live two-way conversation up to N minutes.
- Snooze and "I'm awake" handling.

### 3.8 "What I'm doing" photos
- The twin can decide (tool call) to send a scene photo, such as "sitting at a café table with a latte" or "walking in the park".
- Generated with a **FLUX LoRA** trained on the creator's verified photos (PuLID/InstantID as a quick no-training fallback).
- Scenes are restricted to an **allow-listed scene catalog** plus safe free-form scenes passing the prompt filter. Never explicit, never suggestive, never involving minors, never other real people.
- Every image has a visible "AI-generated" badge and **C2PA** content credentials.
- Common scenes are pre-generated and cached per creator to reduce cost and latency.

### 3.9 Paid live calls with the real creator
- Creator publishes availability (weekly recurring slots + one-off slots + blackout dates), slot length, price, buffer time.
- Fan books and pays in advance. Booking holds a slot for 10 minutes until payment succeeds.
- Call happens in-app on LiveKit (video or audio, creator chooses). Clear UI state: "**Live with the real [Creator]**" vs "AI twin".
- Cancellation and refund policy, no-show handling, reminders by push 24h and 15m before.

### 3.10 Creator dashboard
- Twin status (draft, training, live, paused).
- Persona editor and "test my twin" sandbox chat.
- Content controls: topics to avoid, allowed scene list, max explicitness (always non-explicit), languages.
- Availability calendar and bookings.
- Earnings, payouts, fan stats (counts only, no private message reading by default; see privacy).
- Kill switch: pause twin instantly, delete twin and all likeness assets.

### 3.11 Admin / Trust & Safety
- Queue of flagged messages, images and reports.
- Verification review for failed or borderline liveness / face-match.
- Ability to suspend a fan, pause a twin, issue refunds.
- Audit log of every admin action.

---

## 4. User flows

### 4.1 Creator onboarding
```
Sign up → Verify email → ID + liveness scan → Face match ok? 
  → no: retry (max 3) → manual review queue
  → yes: Sign likeness & voice consent → Upload photos (face-matched)
  → Record voice (live phrase + guided script) → Persona questionnaire
  → Connect socials OR upload data export → Persona builder generates draft
  → Creator reviews/edits persona → Test twin in sandbox
  → Set pricing & availability → Connect payouts (Stripe Connect) → Publish twin
```

### 4.2 Fan onboarding
```
Install app → Sign up → Age check (18+) → Accept terms + AI disclosure
→ Browse/search creators → Open creator page → Start chat (free trial messages)
→ Buy credits / subscribe
```

### 4.3 Chat message
```
Fan sends message → moderation (input) → load persona + fan memory + recent turns
→ Claude streams reply (may call tools: send_photo, send_voice_note, suggest_booking)
→ moderation (output) → stream to client → save message
→ async: memory extraction, credit deduction, analytics
```

### 4.4 Alarm call
```
Fan creates alarm → stored with timezone + RRULE → scheduler tick every minute
→ T-3 min: pre-generate greeting audio → T-0: send VoIP push (or Twilio call)
→ fan answers → LiveKit room joins twin agent → plays greeting (with AI disclosure)
→ live conversation up to max minutes → hang up → log + bill
→ no answer: retry after snooze interval (max 2 retries)
```

### 4.5 Live call booking
```
Fan opens creator availability → picks slot → slot held 10 min → payment
→ payment success webhook → booking confirmed → both get calendar event + push
→ at start time: both join LiveKit room (verified creator identity on join)
→ call ends at slot end (+ 1 min grace) → payout ledger entry
```

---

## 5. System architecture

```
                ┌──────────────────────┐        ┌──────────────────────┐
                │  Fan mobile app      │        │ Creator web dashboard│
                │  React Native (Expo) │        │ Next.js + Tailwind   │
                └─────────┬────────────┘        └──────────┬───────────┘
                          │ HTTPS / WebSocket / WebRTC     │
                          ▼                                ▼
     ┌──────────────────────────────────────────────────────────────────┐
     │                         API layer                                │
     │  Next.js Route Handlers (/api/*)  +  Supabase Edge Functions     │
     │  (auth via Supabase JWT, RLS on every table)                      │
     └───────┬───────────────┬───────────────┬───────────────┬─────────┘
             │               │               │               │
     ┌───────▼─────┐  ┌──────▼──────┐  ┌─────▼──────┐  ┌─────▼────────┐
     │ Supabase    │  │ Job runner  │  │ LiveKit    │  │ Payments     │
     │ Postgres    │  │ Supabase    │  │ Cloud +    │  │ Stripe /     │
     │ + pgvector  │  │ cron/queues │  │ Agents     │  │ Lemon Sq. /  │
     │ Storage     │  │ or Inngest  │  │ (Python)   │  │ PromptPay QR │
     │ Auth        │  └──────┬──────┘  └─────┬──────┘  └──────────────┘
     └─────────────┘         │               │
                             ▼               ▼
        ┌────────────────────────────────────────────────────────────┐
        │                 AI services                                 │
        │  Claude API (chat, persona, memory, moderation assist)      │
        │  ElevenLabs (voice clone + TTS)   Deepgram (STT)            │
        │  fal.ai / Replicate / Modal (FLUX LoRA training + inference)│
        │  Moderation: OpenAI omni-moderation or AWS Rekognition      │
        │  AWS Rekognition (liveness, face compare, image moderation) │
        │  C2PA signing service (c2pa-rs / c2patool)                  │
        └────────────────────────────────────────────────────────────┘
        Push: Expo Notifications + APNs VoIP (PushKit) + FCM
        Phone (opt-in): Twilio Voice or LiveKit SIP
```

### Key architectural decisions

- **Supabase is the system of record.** All tables use Row Level Security. Server-side code uses the service role key only inside API routes, edge functions and workers.
- **Next.js API routes** host the public API used by both the mobile app and the dashboard (one codebase for business logic). Long-running work goes to jobs.
- **LiveKit Agents worker (Python)** is a separate deployable service that handles real-time voice for AI voice chat and alarm calls. It calls the same internal API for persona/memory/billing.
- **Jobs** (LoRA training, persona building, memory extraction, alarm dispatch, image generation, payouts) run through **Inngest** (recommended for retries, step functions, and cron) or Supabase `pg_cron` + queues. **[DECISION]** default: Inngest.
- **Streaming chat** uses Server-Sent Events from `/api/chat/stream`. Messages are also written to Postgres and broadcast via Supabase Realtime so other devices stay in sync.

---

## 6. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Monorepo | pnpm workspaces + Turborepo | `apps/mobile`, `apps/web`, `services/voice-agent`, `packages/*` |
| Mobile | React Native, **Expo** (SDK latest), Expo Router, TypeScript | Requires a **development build** (not Expo Go) for LiveKit, CallKit/PushKit |
| Mobile UI | NativeWind (Tailwind for RN), Reanimated | |
| Web dashboard | **Next.js** (App Router), **Tailwind CSS**, shadcn/ui, TypeScript | Also hosts `/api/*` |
| Auth, DB, storage | **Supabase** (Auth, Postgres 15+, Storage, Realtime, pgvector, pg_cron) | |
| Jobs / scheduling | **Inngest** (default) or Supabase cron + queues | |
| LLM | **Claude API**: `claude-sonnet-5-5` for chat and voice (speed/cost), `claude-opus-5-5` for persona building, `claude-haiku-5-5` for memory extraction, classification and safety checks | Use prompt caching on persona system prompt |
| Embeddings | Voyage AI (`voyage-3` family) or OpenAI `text-embedding-3-small` | 1024 or 1536 dims, stored in pgvector |
| TTS / voice clone | **ElevenLabs** (Professional or Instant Voice Clone) | Self-hosted F5-TTS / CosyVoice later for cost |
| STT | **Deepgram** (streaming, Nova model) | Whisper as fallback for uploaded audio |
| Real-time voice | **LiveKit Cloud + LiveKit Agents (Python)** | VAD (Silero), turn detection, barge-in |
| Phone calls (opt-in) | Twilio Programmable Voice or LiveKit SIP trunk | |
| Push | Expo Notifications, APNs VoIP (PushKit), FCM | `react-native-callkeep` or `@livekit/react-native` + CallKit |
| Image generation | **FLUX.1 LoRA** via fal.ai (training + inference); PuLID / InstantID fallback | RunPod / Modal for self-hosting later |
| Image provenance | **C2PA** via `c2pa-node` / `c2patool` + visible badge overlay | |
| Liveness / face match | **AWS Rekognition Face Liveness** + `CompareFaces` + `DetectModerationLabels` | FaceTec alternative |
| Moderation | OpenAI omni-moderation (text + image, free) and/or AWS Rekognition image moderation, plus Claude Haiku classifier for persona-specific rules | |
| Payments | **Stripe** (Checkout, Billing, Connect Express for payouts) or Lemon Squeezy; **PromptPay QR** (via Stripe PromptPay or Omise/Opn), OnePay where needed | See section 11 for app store rules |
| Observability | Sentry (apps + services), PostHog (product analytics), Langfuse or Helicone (LLM tracing) | |
| Hosting | Vercel (web/API), LiveKit Cloud, Fly.io or Railway (voice agent), Supabase Cloud | |

---

## 7. Data model (Postgres / Supabase)

All tables have `id uuid primary key default gen_random_uuid()`, `created_at timestamptz default now()`, `updated_at timestamptz` unless noted. Enable `pgvector` (`create extension vector`). Every table has RLS enabled.

### 7.1 Identity and profiles

```sql
create type user_role as enum ('fan', 'creator', 'admin');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'fan',
  display_name text not null,
  avatar_url text,
  locale text default 'en',
  timezone text not null default 'UTC',
  date_of_birth date,
  age_verified_at timestamptz,          -- fan 18+ check passed
  phone_e164 text,
  phone_verified_at timestamptz,
  is_suspended boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table creators (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique not null references profiles(id) on delete cascade,
  handle text unique not null,            -- public slug
  bio text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','in_review','verified','rejected')),
  verified_at timestamptz,
  reference_face_s3_key text,             -- liveness reference image (private bucket)
  stripe_account_id text,
  payout_enabled boolean default false,
  commission_bps int not null default 2000,  -- 20% platform fee
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table identity_verifications (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  provider text not null,                 -- 'aws_rekognition' | 'facetec'
  liveness_session_id text,
  liveness_confidence numeric,
  id_document_match_similarity numeric,
  result text not null check (result in ('passed','failed','manual_review')),
  raw_result jsonb,                       -- minimal, no raw images
  created_at timestamptz default now()
);

create table consents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  consent_type text not null,  -- 'likeness_clone','voice_clone','social_import','fan_terms','ai_disclosure','phone_calls','marketing'
  consent_version text not null,
  granted boolean not null,
  ip inet,
  user_agent text,
  created_at timestamptz default now()
);
```

### 7.2 Twin, assets and persona

```sql
create table twins (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid unique not null references creators(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','training','review','live','paused','deleted')),
  persona jsonb not null default '{}'::jsonb,     -- structured persona (see 9.1)
  system_prompt text,                              -- compiled prompt
  persona_version int not null default 1,
  voice_provider text default 'elevenlabs',
  voice_id text,                                   -- ElevenLabs voice id
  image_lora_url text,                             -- trained LoRA weights
  image_lora_trigger text,                         -- e.g. 'TOK_creatorhandle'
  languages text[] default '{en}',
  topics_to_avoid text[] default '{}',
  allowed_scene_ids uuid[] default '{}',
  free_messages_for_new_fans int default 10,
  published_at timestamptz,
  paused_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz
);

create table creator_assets (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  kind text not null check (kind in ('photo','voice_sample','voice_live_phrase','social_export')),
  storage_path text not null,               -- private bucket path
  face_match_similarity numeric,            -- photos
  speaker_match_score numeric,              -- voice
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  rejection_reason text,
  duration_seconds numeric,
  created_at timestamptz default now()
);

create table social_connections (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  platform text not null check (platform in ('instagram','facebook','tiktok')),
  method text not null check (method in ('oauth','data_export')),
  external_user_id text,
  access_token_encrypted text,             -- encrypt with pgsodium/Vault
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  status text default 'active',
  unique (creator_id, platform)
);

create table persona_sources (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  source text not null,          -- 'instagram_caption','tiktok_description','fb_post','questionnaire','faq'
  external_id text,
  content text not null,
  posted_at timestamptz,
  embedding vector(1024),
  is_style_example boolean default false,
  excluded boolean default false            -- creator can exclude items
);
create index on persona_sources using hnsw (embedding vector_cosine_ops);

create table creator_faq (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  question text not null,
  answer text not null,
  embedding vector(1024)
);
```

### 7.3 Fans, conversations and memory

```sql
create table fan_creator_relationships (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references profiles(id) on delete cascade,
  creator_id uuid not null references creators(id) on delete cascade,
  nickname_for_fan text,
  free_messages_remaining int not null default 10,
  is_blocked boolean default false,       -- creator or T&S block
  last_interaction_at timestamptz,
  unique (fan_id, creator_id)
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid unique not null references fan_creator_relationships(id) on delete cascade,
  summary text,                              -- rolling summary of older turns
  summary_updated_at timestamptz
);

create type message_sender as enum ('fan','twin','creator','system');
create type message_kind as enum ('text','voice_note','image','call_event','disclosure');

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender message_sender not null,
  kind message_kind not null default 'text',
  content text,
  media_id uuid,                              -- references generated_media
  is_ai_generated boolean not null,           -- true for every twin message
  moderation_status text default 'ok' check (moderation_status in ('ok','flagged','blocked')),
  moderation_labels jsonb,
  tokens_in int, tokens_out int,
  credits_charged int default 0,
  created_at timestamptz default now()
);
create index on messages (conversation_id, created_at desc);

create table fan_memories (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references fan_creator_relationships(id) on delete cascade,
  category text,              -- 'name','birthday','work','study','family','pet','preference','event','other'
  content text not null,      -- "Fan's exam is on Dec 3"
  importance smallint default 3,      -- 1-5
  source_message_id uuid references messages(id) on delete set null,
  embedding vector(1024),
  expires_at timestamptz,             -- for time-bound facts
  created_at timestamptz default now()
);
create index on fan_memories using hnsw (embedding vector_cosine_ops);
```

### 7.4 Media generation

```sql
create table scene_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,            -- 'cafe_coffee','park_walk','desk_working','cooking'
  label text not null,
  prompt_template text not null,        -- '{trigger} sitting at a wooden cafe table holding a latte, ...'
  time_of_day text[],                   -- 'morning','afternoon','evening'
  is_active boolean default true
);

create table generated_media (
  id uuid primary key default gen_random_uuid(),
  twin_id uuid not null references twins(id) on delete cascade,
  kind text not null check (kind in ('image','audio')),
  scene_id uuid references scene_catalog(id),
  prompt text,
  storage_path text not null,
  c2pa_manifest_id text,
  has_visible_ai_badge boolean not null default true,
  moderation_status text not null default 'pending',
  is_cached_variant boolean default false,   -- reusable pre-generated scene
  cost_usd numeric(10,4),
  created_at timestamptz default now()
);
```

### 7.5 Alarms and calls

```sql
create table alarms (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references fan_creator_relationships(id) on delete cascade,
  local_time time not null,                 -- 07:00
  timezone text not null,                   -- 'Asia/Bangkok'
  days_of_week smallint[] not null,         -- 1=Mon..7=Sun
  delivery text not null default 'voip' check (delivery in ('voip','phone')),
  topic text,
  max_duration_seconds int default 180,
  snooze_minutes int default 5,
  max_retries smallint default 2,
  is_active boolean default true,
  next_fire_at timestamptz not null,        -- computed in UTC, indexed
  created_at timestamptz default now()
);
create index on alarms (next_fire_at) where is_active;

create table calls (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('ai_voice_chat','ai_alarm','live_creator')),
  relationship_id uuid references fan_creator_relationships(id) on delete set null,
  alarm_id uuid references alarms(id) on delete set null,
  booking_id uuid,                           -- references bookings
  livekit_room text,
  twilio_call_sid text,
  status text not null default 'scheduled'
    check (status in ('scheduled','ringing','in_progress','completed','missed','failed','cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds int,
  credits_charged int default 0,
  disclosure_played boolean default false,   -- must be true for AI calls
  created_at timestamptz default now()
);
```

### 7.6 Live call bookings

```sql
create table availability_rules (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  kind text not null check (kind in ('weekly','one_off','blackout')),
  weekday smallint,                       -- for weekly
  start_local time, end_local time,
  date date,                              -- for one_off/blackout
  timezone text not null,
  slot_minutes int not null default 15,
  buffer_minutes int not null default 5,
  price_minor int not null,               -- price in minor units
  currency text not null default 'THB',
  call_mode text default 'video' check (call_mode in ('video','audio'))
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id),
  fan_id uuid not null references profiles(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'held'
    check (status in ('held','confirmed','completed','cancelled_by_fan','cancelled_by_creator','no_show_fan','no_show_creator','refunded')),
  hold_expires_at timestamptz,
  price_minor int not null,
  currency text not null,
  payment_id uuid,
  created_at timestamptz default now(),
  exclude using gist (creator_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('held','confirmed'))    -- no double booking (needs btree_gist)
);
```

### 7.7 Payments and ledger

```sql
create table products (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references creators(id),   -- null = platform-wide credit pack
  kind text not null check (kind in ('subscription','credit_pack','live_call')),
  name text not null,
  price_minor int not null,
  currency text not null,
  credits int,                                -- for credit packs
  interval text,                              -- 'month' for subscriptions
  stripe_price_id text,
  iap_product_id text,                        -- App Store / Play product id
  is_active boolean default true
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references profiles(id),
  creator_id uuid references creators(id),
  product_id uuid references products(id),
  provider text not null check (provider in ('stripe','lemonsqueezy','promptpay','onepay','apple_iap','google_iap')),
  provider_ref text not null,
  amount_minor int not null,
  currency text not null,
  status text not null check (status in ('pending','succeeded','failed','refunded')),
  created_at timestamptz default now(),
  unique (provider, provider_ref)
);

create table credit_ledger (                  -- append-only
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references profiles(id),
  delta int not null,                         -- +purchase, -usage
  reason text not null,                       -- 'purchase','chat_message','voice_minute','image','alarm','refund','promo'
  ref_id uuid,
  created_at timestamptz default now()
);
create view credit_balances as
  select fan_id, sum(delta)::int as balance from credit_ledger group by fan_id;

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references profiles(id),
  creator_id uuid not null references creators(id),
  provider text not null,
  provider_subscription_id text not null,
  status text not null,                       -- 'active','past_due','canceled'
  current_period_end timestamptz
);

create table creator_earnings (               -- append-only
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id),
  payment_id uuid references payments(id),
  gross_minor int not null,
  platform_fee_minor int not null,
  net_minor int not null,
  currency text not null,
  payout_status text default 'pending',
  created_at timestamptz default now()
);
```

### 7.8 Safety

```sql
create table moderation_events (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null,    -- 'message','image','audio','profile'
  subject_id uuid not null,
  stage text not null,           -- 'input','output','image_prompt','image_result'
  provider text not null,
  labels jsonb,
  action text not null check (action in ('allowed','rewritten','blocked','escalated')),
  created_at timestamptz default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles(id),
  subject_type text not null,
  subject_id uuid not null,
  reason text not null,
  details text,
  status text default 'open' check (status in ('open','reviewing','actioned','dismissed')),
  resolved_by uuid references profiles(id),
  resolved_at timestamptz,
  created_at timestamptz default now()
);

create table audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id uuid,
  metadata jsonb,
  created_at timestamptz default now()
);
```

### 7.9 Storage buckets

| Bucket | Access | Contents |
|---|---|---|
| `verification-private` | service role only | liveness reference image (delete raw ID images after check) |
| `creator-assets-private` | service role only | training photos, voice samples, social exports |
| `generated-media` | signed URLs, scoped to the fan who received it | AI images and voice notes |
| `public` | public | creator avatar, cover image |

### 7.10 RLS summary

- `profiles`: user reads/updates own row. Public creator fields exposed through a `public_creators` view.
- `messages`, `conversations`, `fan_memories`, `alarms`: fan can read rows where `relationship.fan_id = auth.uid()`. Creators **cannot** read fan messages by default (privacy). Writes only by service role.
- `twins`, `creator_assets`, `persona_sources`, `availability_rules`: creator can read/write own rows.
- `bookings`: fan reads own bookings; creator reads bookings where they are the creator.
- Ledgers, payments, moderation, audit: service role only; admin read via an `is_admin()` function.

---

## 8. API and endpoints

Base: `https://<web-domain>/api`. Auth: `Authorization: Bearer <supabase_jwt>`. JSON in/out. Validate every body with **Zod** (shared schemas in `packages/shared`). Errors use `{ error: { code, message } }`.

### 8.1 Auth and profile
| Method | Path | Description |
|---|---|---|
| GET | `/me` | Current profile, role, balances |
| PATCH | `/me` | Update display name, timezone, locale |
| POST | `/me/age-verification` | Start fan age check (DOB + provider check) |
| POST | `/me/phone/verify/start` · `/me/phone/verify/check` | Twilio Verify OTP for phone alarm opt-in |
| POST | `/me/consents` | Record a consent `{type, version, granted}` |
| DELETE | `/me` | Delete account and data (GDPR/PDPA) |

### 8.2 Creator onboarding
| Method | Path | Description |
|---|---|---|
| POST | `/creator/apply` | Create creator row |
| POST | `/creator/verification/liveness-session` | Create AWS Face Liveness session, returns session id |
| POST | `/creator/verification/complete` | Fetch liveness result, compare with ID, set status |
| POST | `/creator/assets/upload-url` | Signed upload URL `{kind}` |
| POST | `/creator/assets/:id/finalize` | Run face/speaker match, accept/reject |
| GET | `/creator/voice/live-phrase` | Random phrase to read for live voice proof |
| POST | `/creator/voice/clone` | Create ElevenLabs voice (requires accepted samples + consent) |
| POST | `/creator/images/train` | Start LoRA training job (requires ≥15 accepted photos) |
| GET | `/creator/social/:platform/oauth-url` | OAuth start URL |
| GET | `/creator/social/:platform/callback` | OAuth callback, stores tokens |
| POST | `/creator/social/import` | Upload data export ZIP for parsing |
| POST | `/creator/persona/build` | Run persona builder job |
| GET / PUT | `/creator/persona` | Read / edit persona JSON |
| POST | `/creator/twin/test-chat` | Sandbox chat (not billed, not stored for fans) |
| POST | `/creator/twin/publish` · `/pause` · `/resume` | Status changes |
| DELETE | `/creator/twin` | Delete twin, voice, LoRA, assets (irreversible, confirmation token) |
| CRUD | `/creator/availability` | Availability rules |
| GET | `/creator/bookings` | Upcoming/past bookings |
| GET | `/creator/earnings` | Earnings and payouts |
| POST | `/creator/payouts/onboard` | Stripe Connect Express onboarding link |

### 8.3 Fan discovery and chat
| Method | Path | Description |
|---|---|---|
| GET | `/creators?query=&cursor=` | List/search live twins |
| GET | `/creators/:handle` | Public creator page, products, next available slots |
| POST | `/creators/:handle/follow` | Create relationship + conversation |
| GET | `/conversations` | Fan's conversations |
| GET | `/conversations/:id/messages?before=` | Paginated history |
| POST | `/chat/stream` | `{conversationId, text}` → **SSE** stream of events: `delta`, `tool` (image/voice pending), `media`, `done`, `error` |
| POST | `/messages/:id/voice-note` | Get/generate TTS for a twin message |
| GET | `/fan/memories?creator=` | Fan can view what the twin remembers |
| DELETE | `/fan/memories/:id` | Fan deletes a memory |
| POST | `/reports` | Report a message/image/profile |

### 8.4 Voice calls (AI)
| Method | Path | Description |
|---|---|---|
| POST | `/calls/ai/start` | `{conversationId}` → checks credits, creates `calls` row + LiveKit room, dispatches twin agent, returns LiveKit token |
| POST | `/calls/:id/end` | End call, finalize billing |

### 8.5 Alarms
| Method | Path | Description |
|---|---|---|
| GET | `/alarms` | Fan's alarms |
| POST | `/alarms` | Create `{creatorHandle, localTime, timezone, daysOfWeek, delivery, topic}` |
| PATCH | `/alarms/:id` | Edit / toggle |
| DELETE | `/alarms/:id` | Delete |
| POST | `/alarms/:id/answer` | App reports answered (VoIP), returns LiveKit token |
| POST | `/alarms/:id/snooze` · `/dismiss` | |
| POST | `/devices` | Register push tokens `{expoToken, voipToken, platform}` |

### 8.6 Bookings (live creator calls)
| Method | Path | Description |
|---|---|---|
| GET | `/creators/:handle/slots?from=&to=` | Computed free slots |
| POST | `/bookings` | Hold a slot `{creatorHandle, startsAt}` → returns booking + payment session |
| POST | `/bookings/:id/cancel` | Cancel per policy |
| POST | `/bookings/:id/join` | Returns LiveKit token (only within join window; creator identity verified) |

### 8.7 Payments
| Method | Path | Description |
|---|---|---|
| POST | `/checkout` | `{productId}` → Stripe Checkout URL / PromptPay QR payload |
| POST | `/iap/verify` | Verify App Store / Play receipt, grant credits/subscription |
| GET | `/wallet` | Credit balance + transactions |
| POST | `/webhooks/stripe` | Stripe events (signature verified) |
| POST | `/webhooks/lemonsqueezy` · `/webhooks/promptpay` | |
| POST | `/webhooks/twilio/status` | Phone call status |
| POST | `/webhooks/livekit` | Room/participant events for call duration and billing |
| POST | `/webhooks/fal` | LoRA training / image job completion |

### 8.8 Admin
| Method | Path | Description |
|---|---|---|
| GET | `/admin/reports` · `/admin/moderation` · `/admin/verifications` | Queues |
| POST | `/admin/twins/:id/pause` · `/admin/users/:id/suspend` · `/admin/payments/:id/refund` | Actions (audit-logged) |

### 8.9 Internal (service-to-service, shared secret)
| Method | Path | Description |
|---|---|---|
| POST | `/internal/agent/context` | Voice agent fetches persona, memory, recent turns |
| POST | `/internal/agent/turn` | Voice agent saves transcript turns |
| POST | `/internal/agent/bill` | Voice agent reports billable seconds |

---

## 9. AI pipelines

### 9.1 Persona builder (job)

1. Collect `persona_sources` (questionnaire, FAQ, social text, max ~200 items, newest and most-engaged first).
2. Call `claude-opus-5-5` with a structured-output prompt to produce:

```json
{
  "display_name": "Mina",
  "fan_nickname": "my sunshine",
  "languages": ["th", "en"],
  "speaking_style": {
    "tone": "warm, playful, encouraging",
    "sentence_length": "short",
    "emoji_usage": "moderate: ✨😆☕",
    "catchphrases": ["let's goooo", "drink water ok?"],
    "code_switching": "mixes Korean and English"
  },
  "interests": ["coffee", "k-drama", "pilates"],
  "daily_routine": [{"time": "07:00", "activity": "morning coffee"}, {"time": "13:00", "activity": "editing videos"}],
  "facts": ["From Chiang Mai", "Has a cat named Mochi"],
  "topics_to_avoid": ["ex-boyfriend", "politics"],
  "boundaries": ["no romantic roleplay", "no meeting in person", "no personal address or location"],
  "style_example_ids": ["..."]
}
```

3. Compile `system_prompt` from the persona JSON with a fixed **safety preamble** that the creator cannot edit (section 12.4).
4. Creator reviews and edits in the dashboard. Each save increments `persona_version`.

### 9.2 Chat generation

For each fan message:

1. **Input moderation** (fast classifier). Block or respond with a safe redirect if it violates policy.
2. **Context assembly:**
   - System: safety preamble + compiled persona (cached with prompt caching, cache key per `twin_id:persona_version`).
   - Retrieved: top-k (k=8) `fan_memories` by similarity + all `importance >= 4` memories, top-k (k=5) style examples, top-k (k=3) FAQ answers.
   - Conversation: rolling `summary` + last 20 turns.
   - Runtime facts: fan's local time, day of week, creator's "current activity" from `daily_routine`.
3. **Generate** with `claude-sonnet-5-5`, streaming, `max_tokens` ~400. Tools available:
   - `send_scene_photo({scene_slug | description})` — at most N per day per fan, creator-toggleable.
   - `send_voice_note({text})` — speak the reply in the creator's voice.
   - `suggest_live_call()` — show the booking card when the fan asks to talk to the real creator.
   - `save_memory({category, content, importance})` — optional inline; also done async.
4. **Output moderation** on the final text. If flagged, replace with a safe fallback and log.
5. Persist, deduct credits, broadcast via Realtime.
6. **Async memory job** (`claude-haiku-5-5`): extract new facts from the last exchange, dedupe against existing memories by similarity (> 0.9 = update instead of insert). Update the rolling summary every 30 messages.

**Honesty rule in the prompt:** if the fan sincerely asks "are you real?" or "is this really you?", the twin must say it is the AI twin of the creator. It must never claim to be the human creator, never claim to be physically somewhere specific in real time as fact, and never promise in-person meetings.

### 9.3 Voice (real-time)

LiveKit Agents worker (`services/voice-agent`, Python):

- Pipeline: Silero VAD → Deepgram streaming STT → turn detector → Claude (`claude-sonnet-5-5`, streaming) → ElevenLabs streaming TTS (creator's `voice_id`, low-latency model) → LiveKit audio track.
- Target latency: < 1.2 s from end of fan speech to first audio.
- Spoken disclosure first: e.g. "Hi, it's Mina's AI twin!" (localized, from template, cannot be disabled).
- Transcripts saved as messages with `kind = 'call_event'` summaries + full transcript in storage.
- Hard time limit from credits; warn at 1 minute remaining.

### 9.4 Voice cloning

- ElevenLabs voice created only via `/creator/voice/clone`, which checks: creator verified, voice consent granted, live-phrase sample accepted, speaker-match ≥ threshold for all samples.
- Store only `voice_id`; label the voice in ElevenLabs with the creator id.
- On twin deletion, call ElevenLabs delete voice API and remove samples.

### 9.5 Image generation

- **Training:** fal.ai FLUX LoRA trainer with 15–30 accepted photos, auto-captioned, trigger word `TOK_<handle>`. Webhook stores `image_lora_url`. Training only starts after all photos pass face-match against the verified reference.
- **Inference:** fal.ai FLUX dev/schnell + LoRA. Prompt built from `scene_catalog.prompt_template` + time of day + outfit modifiers, with a fixed negative/safety suffix.
- **Free-form scenes:** the model's requested description is passed through a prompt classifier (Haiku) that allows only everyday, non-suggestive, adult-only, solo-person scenes. Otherwise fall back to the closest catalog scene.
- **Post-checks:** image moderation (nudity, suggestive, violence) + face-match against the creator reference (must match the creator, rejects drift into someone else) → overlay a visible "AI" badge → embed C2PA manifest (`c2pa.actions: created`, `digitalSourceType: trainedAlgorithmicMedia`) → store.
- **Caching:** per creator, pre-generate 3–5 variants for each active catalog scene and time of day. Serve a cached variant not yet seen by that fan when possible; generate fresh otherwise.
- **Rate limits:** default 3 photos per fan per day, configurable by creator.

---

## 10. Scheduling and calls

### 10.1 Alarm scheduler

- `alarms.next_fire_at` (UTC) is computed from `local_time`, `timezone`, `days_of_week` using `date-fns-tz` / Luxon. Recompute after each fire and on edit. Handle DST.
- Inngest cron every minute (or `pg_cron`): select alarms with `next_fire_at <= now() + interval '3 minutes'` and not yet prepared, using `FOR UPDATE SKIP LOCKED`.
- T-3 min: generate greeting text (Claude Haiku/Sonnet with persona + memory + topic) and TTS audio; cache in storage.
- T-0: dispatch:
  - **VoIP:** send APNs VoIP push (iOS, must report call to CallKit immediately) or FCM high-priority data message (Android, full-screen intent). Fan answers → app calls `/alarms/:id/answer` → joins LiveKit room → agent plays greeting then continues live.
  - **Phone:** Twilio outbound call to verified number; TwiML `<Connect><Stream>` or LiveKit SIP to the same agent. Caller ID is the platform's number with a registered caller name.
- No answer in 45 s → `missed`, retry after `snooze_minutes`, up to `max_retries`.
- Billing: each alarm costs a fixed credit amount + per-minute after the first minute.

### 10.2 Live call bookings

- Slot computation: expand `availability_rules` into slots in the creator's timezone, subtract blackouts, confirmed/held bookings and buffers, return in fan's timezone.
- Holding uses the exclusion constraint on `bookings` to prevent double booking.
- Hold expiry job releases `held` bookings past `hold_expires_at`.
- Join window: 5 min before start until end. The creator must be signed in on their verified account; optionally a quick re-liveness check for the first call of the day **[DECISION]** default: off for MVP.
- Calls auto-end at `ends_at + 1 min`.
- Policy defaults: fan cancels ≥ 24 h → full refund; < 24 h → no refund; creator cancels or no-show → full refund + credit bonus.
- Payout: earnings recorded after call completed; Stripe Connect transfer on a weekly schedule.

---

## 11. Payments

- **Monetization:** per-creator monthly subscription (includes N messages + M voice minutes), credit packs (messages, voice minutes, photos, alarms), and paid live calls.
- **Platform fee:** default 20% (`creators.commission_bps`), configurable.
- **App store rules (important):**
  - Digital goods consumed in the app (AI chat credits, subscriptions to the AI twin, alarm calls) must use **Apple In-App Purchase / Google Play Billing** in the mobile app. Use RevenueCat to simplify. **[DECISION]** default: RevenueCat for IAP.
  - Paid **real-time 1:1 calls with a real person** can generally use an external processor (Stripe) under App Store "person-to-person services" rules, but verify current guidelines before launch.
  - Web purchases (creator dashboard or a fan web checkout) can use Stripe / Lemon Squeezy / PromptPay.
- **Local payments:** PromptPay QR via Stripe (PromptPay is supported for Thai Stripe accounts) or Omise/Opn; OnePay for Laos. Credits are granted only on a verified webhook.
- **Idempotency:** `payments (provider, provider_ref)` unique; webhook handlers must be idempotent.
- **Creator payouts:** Stripe Connect Express; creators complete KYC in Stripe onboarding.

---

## 12. Safety, trust and compliance (required)

These rules are **product requirements, not nice-to-haves**. Implement them in the first milestone that touches each feature, and add tests for them.

### 12.1 AI disclosure (EU AI Act Art. 50, app store policies)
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
- Creators **cannot read fan chats** by default. Aggregated stats only. (If later added, require fan notice and consent.)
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

## 13. Non-functional requirements

| Area | Target |
|---|---|
| Chat latency | First token < 1.5 s p95 |
| Voice latency | < 1.2 s end-of-speech to first audio p50, < 2 s p95 |
| Image latency | Cached < 1 s; fresh < 15 s (show "taking a photo…" placeholder) |
| Alarm accuracy | Fires within ±30 s of scheduled time |
| Availability | 99.5% for MVP |
| Security | RLS on all tables, secrets in env/Vault, webhook signatures verified, rate limiting on all public endpoints (Upstash Redis) |
| Cost guardrails | Per-fan daily cost cap; per-request token limits; caching of persona prompt and scenes |
| i18n | English + Korean + Vietnamese at launch; all UI and disclosure text localized (`packages/shared/src/i18n`) |
| Accessibility | Screen-reader labels, captions for voice notes (transcript) |

---

## 14. Repository layout and conventions

```
creator-twin/
├─ apps/
│  ├─ mobile/                 # Expo app (fan app + creator "go live" screen)
│  │  ├─ app/                 # Expo Router screens
│  │  ├─ components/
│  │  └─ lib/ (api client, livekit, push, callkit)
│  └─ web/                    # Next.js: creator dashboard, admin, /api routes
│     ├─ app/(dashboard)/
│     ├─ app/(admin)/
│     ├─ app/api/
│     └─ lib/ (supabase server client, claude, elevenlabs, fal, stripe, moderation)
├─ services/
│  └─ voice-agent/            # Python LiveKit Agents worker
│     ├─ agent.py
│     ├─ persona_client.py
│     └─ Dockerfile
├─ packages/
│  ├─ shared/                 # Zod schemas, types, constants, disclosure strings
│  ├─ ai/                     # prompt builders, persona compiler, safety preamble, tools
│  └─ jobs/                   # Inngest functions
├─ supabase/
│  ├─ migrations/             # SQL from section 7
│  ├─ seed.sql                # scene_catalog seed, demo creator
│  └─ functions/              # edge functions if used
├─ tests/
│  ├─ safety/                 # red-team prompts + acceptance tests (12.9)
│  └─ e2e/                    # Playwright (web), Maestro (mobile)
├─ .env.example
├─ turbo.json
└─ CLAUDE.md                  # copy key rules from this spec
```

Conventions:
- TypeScript strict everywhere; Python 3.12 with type hints in the voice agent.
- All DB changes via Supabase migrations; generate types with `supabase gen types`.
- Zod validation at every API boundary; never trust client-supplied `fan_id` / `creator_id`.
- All AI provider calls go through wrappers in `packages/ai` so moderation, logging and cost tracking are always applied.
- Unit tests with Vitest, Python tests with pytest.

---

## 15. Phased milestones

Estimates assume 1–2 developers working with Claude Code. Each phase ends with a demo.

### Phase 0 — Foundations (week 1–2)
- Monorepo, CI (lint, typecheck, test), Supabase project, migrations for section 7, RLS policies, seed data.
- Supabase Auth in web + mobile, profiles, roles.
- `packages/ai` wrapper with Claude client, moderation wrapper, logging.
- **Done when:** a user can sign up on mobile and web, and migrations + RLS tests pass.

### Phase 1 — Creator onboarding and persona (week 3–5)
- AWS Face Liveness + face compare, verification status, consents.
- Photo upload with face-match, voice recording with live phrase + speaker match.
- Persona questionnaire, Instagram/Facebook/TikTok OAuth (start with one, Instagram recommended) + data export upload parser.
- Persona builder job, persona editor, sandbox chat in dashboard.
- **Done when:** a verified creator can build and test a text-only twin.

### Phase 2 — Fan text chat (week 6–7)
- Fan app: discovery, creator page, chat UI with streaming, disclosure messages, AI labels.
- Context assembly, per-fan memory extraction, rolling summary.
- Input/output moderation, reports, credit ledger with free messages.
- **Done when:** a fan can chat with a live twin that remembers them, and safety tests 12.9 (text items) pass.

### Phase 3 — Voice (week 8–9)
- ElevenLabs voice clone, voice notes in chat.
- LiveKit Agents worker, in-app real-time voice chat with spoken disclosure and per-minute billing.
- **Done when:** p50 voice latency < 1.2 s on a test device.

### Phase 4 — Payments (week 10)
- RevenueCat IAP (credits, subscriptions) in mobile; Stripe/PromptPay on web; webhooks; wallet screen.
- Stripe Connect Express for creators, earnings ledger.
- **Done when:** sandbox purchases grant credits idempotently.

### Phase 5 — Alarm calls (week 11–12)
- Alarm CRUD, scheduler, greeting pre-generation, VoIP push + CallKit / Android full-screen intent, snooze/retry.
- Optional Twilio phone delivery behind opt-in and OTP.
- **Done when:** alarms fire within ±30 s across timezones including DST change tests.

### Phase 6 — "What I'm doing" photos (week 13)
- LoRA training pipeline, scene catalog, image tool in chat, moderation + face-match post-check, AI badge + C2PA, caching.
- **Done when:** images pass the 12.9 image tests and cached scenes return < 1 s.

### Phase 7 — Live creator calls (week 14)
- Availability editor, slot computation, booking hold + payment, LiveKit video/audio room, reminders, cancellations, refunds.
- **Done when:** a fan can book, pay, and complete a call; double booking is impossible.

### Phase 8 — Hardening and launch (week 15–16)
- Admin queues, audit log, rate limits, cost caps, observability, red-team pass, privacy flows (export/delete), app store submission (AI disclosure in listing, age rating 17+/18+).
- **Done when:** all 12.9 checks pass and the app is in TestFlight / Play internal testing.

---

## 16. Environment variables

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_API_BASE_URL=

# AI
ANTHROPIC_API_KEY=
CLAUDE_CHAT_MODEL=claude-sonnet-5-5
CLAUDE_PERSONA_MODEL=claude-opus-5-5
CLAUDE_FAST_MODEL=claude-haiku-5-5
EMBEDDINGS_API_KEY=
ELEVENLABS_API_KEY=sk_758b07acc0ede181deca1323dc14fa9fe389ef54509982cd
DEEPGRAM_API_KEY=
FAL_KEY=
OPENAI_API_KEY=            # moderation endpoint only, optional

# Realtime / calls
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_VERIFY_SERVICE_SID=
TWILIO_CALLER_NUMBER=
APNS_VOIP_KEY_ID=
APNS_TEAM_ID=
APNS_VOIP_PRIVATE_KEY=
FCM_SERVICE_ACCOUNT_JSON=

# AWS (liveness, face compare, image moderation)
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

# Payments
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
REVENUECAT_API_KEY=
REVENUECAT_WEBHOOK_SECRET=
LEMONSQUEEZY_API_KEY=       # optional
OMISE_SECRET_KEY=           # optional, PromptPay alternative

# Jobs / infra
INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
INTERNAL_API_SECRET=
C2PA_SIGNING_CERT=
C2PA_SIGNING_KEY=
SENTRY_DSN=
POSTHOG_KEY=
```

---

## 17. Open decisions

| # | Decision | Default in this spec |
|---|---|---|
| 1 | Jobs: Inngest vs Supabase cron/queues | Inngest |
| 2 | Fan minimum age | 18+ |
| 3 | Romantic roleplay allowed? | No (friendly warmth only) |
| 4 | Mobile IAP handling | RevenueCat |
| 5 | Image backend | fal.ai FLUX LoRA (self-host on RunPod/Modal later) |
| 6 | TTS | ElevenLabs (self-host F5-TTS/CosyVoice later for cost) |
| 7 | Launch markets and languages | Languages: English + Korean (decided 2026-11-26, replaces Thai/Lao) + Vietnamese (2026-12-23). Markets: Thailand + Laos (unchanged, revisit) |
| 8 | Creator can read fan chats? | No |
| 9 | Phone (PSTN) alarm calls in MVP? | Optional, behind opt-in, after VoIP works |
| 10 | Platform fee | 20% |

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
