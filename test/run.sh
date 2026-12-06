#!/usr/bin/env bash
# يشغّل السيرفر المحلي على قاعدة بيانات نضيفة، ينفّذ الاختبار، ويقفل السيرفر.
set -e
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1
rm -rf .wrangler
npx wrangler d1 execute DB --local --file=migrations/0001_init.sql > /dev/null
npx wrangler dev --local --port 8787 > /tmp/suly-wrangler.log 2>&1 &
WPID=$!
trap 'kill $WPID 2>/dev/null || true' EXIT
for i in $(seq 1 60); do
  sleep 1
  if curl -s -o /dev/null http://127.0.0.1:8787/healthz; then break; fi
done
node test/e2e.mjs
