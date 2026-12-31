# syntax=docker/dockerfile:1

FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Stage 1: Install dependencies only for @matchly/web and its workspace packages.
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/core/package.json ./packages/core/package.json
COPY packages/firebase/package.json ./packages/firebase/package.json
COPY packages/matchly-core/package.json ./packages/matchly-core/package.json
COPY packages/matchly-db/package.json ./packages/matchly-db/package.json
COPY packages/matchly-types/package.json ./packages/matchly-types/package.json
COPY packages/store/package.json ./packages/store/package.json
COPY packages/types/package.json ./packages/types/package.json
COPY packages/ui-shared/package.json ./packages/ui-shared/package.json

RUN npm ci \
  --workspace=@matchly/web \
  --workspace=@matchly/db \
  --workspace=@matchly/core \
  --workspace=@matchly/types \
  --include-workspace-root

# Stage 2: Build @matchly/* packages and Next.js standalone bundle.
FROM deps AS builder
ENV NEXT_TELEMETRY_DISABLED=1

COPY tsconfig.json tsconfig.packages.json turbo.json ./
COPY packages/matchly-types ./packages/matchly-types
COPY packages/matchly-core ./packages/matchly-core
COPY packages/matchly-db ./packages/matchly-db
COPY apps/web ./apps/web

RUN npm run build --workspace=@matchly/types \
  && npm run build --workspace=@matchly/core \
  && npm run build --workspace=@matchly/db \
  && npm run build --workspace=@matchly/web

# Stage 3: Minimal non-root production runner.
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs
EXPOSE 3000

CMD ["node", "apps/web/server.js"]
