# =============================================================================
# Sola Backend API (@sola/api) — Multi-Stage Production Dockerfile
# Works seamlessly on Hostinger VPS (Docker Compose) & Render (Cloud Docker).
# Build from monorepo root:
#   docker build -f apps/api/Dockerfile -t sola-api:prod .
# =============================================================================

# Shared slim base with OpenSSL for Prisma engine (installed once, cached across stages)
FROM node:22-slim AS base

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# --- Stage 1: Build shared contracts, Prisma client, NestJS API & compiled seed ---
FROM base AS builder

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/admin/package.json ./apps/admin/

RUN npm ci --workspace=@sola/shared --workspace=@sola/api --include-workspace-root

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build -w @sola/shared \
  && npm run prisma:generate -w @sola/api \
  && npm run build -w @sola/api

# --- Stage 2: Production-only dependencies + offline Prisma CLI & generated client ---
FROM base AS prod-deps

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/admin/package.json ./apps/admin/
COPY apps/api/prisma ./apps/api/prisma

RUN npm ci --omit=dev --workspace=@sola/shared --workspace=@sola/api --include-workspace-root \
  && npm install --no-save prisma@6.19.3 \
  && npx --no-install prisma generate --schema=./apps/api/prisma/schema.prisma

# --- Stage 3: Minimal hardened non-root runtime image ---
FROM base AS runner

ENV NODE_ENV=production
ENV PORT=8000

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder --chown=node:node /app/apps/api/docker-entrypoint.sh ./apps/api/docker-entrypoint.sh

# Strip any Windows CRLF line endings and ensure executable entrypoint
RUN sed -i 's/\r$//' /app/apps/api/docker-entrypoint.sh \
  && chmod +x /app/apps/api/docker-entrypoint.sh

USER node

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8000) + '/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/apps/api/docker-entrypoint.sh"]
