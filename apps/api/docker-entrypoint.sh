#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS_ON_BOOT:-false}" = "true" ]; then
  echo "[sola-api] Running Prisma migrations (migrate deploy)..."
  npx --no-install prisma migrate deploy --schema=/app/apps/api/prisma/schema.prisma
fi

if [ "${RUN_SEED_ON_BOOT:-false}" = "true" ]; then
  echo "[sola-api] Running idempotent database seed..."
  node /app/apps/api/dist/prisma/seed.js
fi

echo "[sola-api] Starting NestJS API server on 0.0.0.0:${PORT:-8000}..."
exec node /app/apps/api/dist/main.js
