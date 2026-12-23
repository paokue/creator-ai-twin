# TwinMe — Creator AI Twin

Monorepo for the creator AI twin platform. The spec is [PROJECT_SPEC.md](PROJECT_SPEC.md); working rules for contributors and Claude Code are in [CLAUDE.md](CLAUDE.md).

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js 16: creator dashboard and `/api/*` for web + mobile |
| `apps/admin` | Next.js 16: the private admin console, a separate site with its own sign-in |
| `apps/mobile` | Expo SDK 58 fan app (Expo Router) |
| `services/voice-agent` | Python LiveKit Agents worker |
| `packages/shared` | Zod schemas, constants, localized AI-disclosure strings |
| `packages/ai` | Claude client, safety preamble, persona compiler, moderation (all AI calls go through here) |
| `packages/jobs` | Inngest functions |
| `supabase/` | Migrations (spec §7), RLS, seed, pgTAP tests |
| `tests/safety` | Spec §12.9 acceptance tests |

## Getting started

Requirements: Node 22.13+ (`.nvmrc` pins 24; Expo SDK 58 needs ≥22.13), pnpm 10, Docker (for local Supabase), Python 3.12+ (voice agent).

```bash
pnpm install
cp .env.example apps/web/.env.local      # fill in values
cp .env.example apps/admin/.env.local    # only the three Supabase values are read
cp .env.example apps/mobile/.env          # only EXPO_PUBLIC_* are read

pnpm db:start        # local Supabase; prints the URL and anon/service keys for the env files
pnpm db:reset        # apply migrations + seed
pnpm db:demo         # add sample reports, fans and payments for the admin console (local only)
pnpm db:test         # RLS and safety-constraint tests
pnpm db:types        # regenerate packages/shared/src/database.types.ts

pnpm web             # website → http://localhost:3000 (own terminal)
pnpm admin           # admin console → http://localhost:3100 (own terminal)
pnpm app             # Expo app server (own terminal; scan with Expo Go)
pnpm db:stop         # stop the local database when you're done
```

Seeded local accounts (password `password123`): `creator@example.com`, `fan@example.com`, `admin@example.com`.

Voice agent:

```bash
cd services/voice-agent
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
.venv/bin/pytest
```

## Checks

`pnpm typecheck` · `pnpm lint` · `pnpm test` · `pnpm test:safety` · `pnpm db:test`
