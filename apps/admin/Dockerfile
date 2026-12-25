# =============================================================================
# Sola Admin Console (@sola/admin) — Multi-Stage Production Dockerfile
# Build from monorepo root:
#   docker build -f apps/admin/Dockerfile -t sola-admin:prod .
# =============================================================================

# --- Stage 1: Build @sola/shared & Next.js standalone bundle ---
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/admin/package.json ./apps/admin/
COPY apps/api/package.json ./apps/api/

RUN npm ci --workspace=@sola/shared --workspace=@sola/admin --include-workspace-root --fetch-retries=5 --fetch-retry-mintimeout=10000

COPY packages/shared ./packages/shared
COPY apps/admin ./apps/admin

ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

RUN npm run build -w @sola/shared \
  && npm run build -w @sola/admin

# --- Stage 2: Minimal hardened non-root Next.js standalone runner ---
FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

COPY --from=builder --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/login').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/admin/server.js"]
