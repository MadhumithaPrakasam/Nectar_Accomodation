#!/bin/sh
set -e

npx prisma migrate deploy

# Seed only if database has not been seeded yet
if [ ! -f /app/data/.seeded ]; then
  npx tsx prisma/seed.ts
  touch /app/data/.seeded
fi

exec node dist/server.js
