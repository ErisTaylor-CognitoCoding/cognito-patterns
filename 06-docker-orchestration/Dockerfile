# Multi-Stage Production Dockerfile
#
# 4 stages: base → deps → build → production
# Separates dependency install, compilation, and runtime for
# optimal layer caching and minimal final image size.

# ── Stage 1: Base ──
FROM node:lts-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable

# ── Stage 2: Dependencies ──
FROM base AS deps
WORKDIR /app

# Copy only package manifests first — Docker caches this layer
# until dependencies change, skipping reinstall on code-only changes
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY server/package.json server/

RUN pnpm install --frozen-lockfile

# ── Stage 3: Build ──
FROM base AS build
WORKDIR /app
COPY --from=deps /app /app
COPY . .

# Build packages in dependency order
RUN pnpm --filter @app/shared build
RUN pnpm --filter @app/db build
RUN pnpm --filter @app/server build

# Assert build output exists — fail fast if compilation silently failed
RUN test -f server/dist/index.js || (echo "ERROR: build output missing" && exit 1)

# ── Stage 4: Production ──
FROM base AS production
WORKDIR /app
COPY --chown=node:node --from=build /app /app

# Data directory with correct ownership
RUN mkdir -p /data && chown node:node /data

ENV NODE_ENV=production \
  HOME=/data \
  HOST=0.0.0.0 \
  PORT=3100

VOLUME ["/data"]
EXPOSE 3100

# Run as non-root for security
USER node
CMD ["node", "server/dist/index.js"]
