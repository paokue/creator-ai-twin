# One image with the website/API and the admin console. docker-compose.yml starts each as its own container.
# Debian, not Alpine: the image badge and Content Credentials libraries are native modules built for glibc.
FROM node:24-bookworm-slim
ENV NEXT_TELEMETRY_DISABLED=1 CI=true
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.34.5
WORKDIR /app

# Dependencies are their own layers: a deployment that only changes code doesn't install them again.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/ai/package.json packages/ai/
COPY packages/jobs/package.json packages/jobs/
COPY tests/safety/package.json tests/safety/
RUN pnpm install --frozen-lockfile --filter "@twinme/web..." --filter "@twinme/admin..." && pnpm store prune
COPY . .

# Public values: Next.js writes them into the browser code, so they are needed while building. Never pass secrets here.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
RUN test -n "$NEXT_PUBLIC_SUPABASE_URL" && test -n "$NEXT_PUBLIC_SUPABASE_ANON_KEY"
RUN pnpm --filter @twinme/web build && pnpm --filter @twinme/admin build \
  && rm -rf apps/*/.next/cache && chown -R node:node apps/web/.next apps/admin/.next

ENV NODE_ENV=production
USER node
