#!/usr/bin/env bash
# يشغّل السيرفر المحلي على قاعدة بيانات نضيفة، ينفّذ الاختبار، ويقفل السيرفر.
# لو مفيش .dev.vars، بيكتب واحد مؤقت بمزوّد وهمي عشان الاختبار ما يستهلكش أي مفتاح حقيقي.
set -e
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1
CREATED_VARS=0
if [ ! -f .dev.vars ]; then
  cat > .dev.vars <<'DV'
SESSION_SECRET=local-test-secret-not-for-production
MOCK_UPSTREAM=1
DV
  CREATED_VARS=1
fi
cleanup() {
  kill $WPID 2>/dev/null || true
  if [ "$CREATED_VARS" = "1" ]; then rm -f .dev.vars; fi
}
rm -rf .wrangler
npx wrangler d1 execute DB --local --file=migrations/0001_init.sql > /dev/null
npx wrangler dev --local --port 8787 > /tmp/suly-wrangler.log 2>&1 &
WPID=$!
trap cleanup EXIT
for i in $(seq 1 60); do
  sleep 1
  if curl -s -o /dev/null http://127.0.0.1:8787/healthz; then break; fi
done
node test/e2e.mjs
