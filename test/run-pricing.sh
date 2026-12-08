#!/usr/bin/env bash
# يشغّل مزوّد وهمي + السيرفر المحلي، يطبّق الهيكل من التطبيق نفسه، يزرع مستخدمين، ويشغّل اختبار الأسعار.
set -u
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1

pkill -f "wrangler dev" 2>/dev/null || true
pkill -f "fake-upstream.mjs" 2>/dev/null || true
sleep 1

rm -rf .wrangler
printf 'SESSION_SECRET=local-test-secret-not-for-production-0123456789\nSECRETS_KEY=local-dev-secrets-key-0123456789abcdef\nADMIN_PATH=ctrl-test-local-2026\n' > .dev.vars
printf 'local-test-secret-not-for-production-0123456789' > .session_secret
for f in migrations/0001_init.sql migrations/0002_google.sql migrations/0003_api_keys_label.sql migrations/0004_invites.sql migrations/0005_billing_referrals.sql migrations/0005_request_key.sql migrations/0006_email_codes.sql; do
  npx wrangler d1 execute DB --local --file="$f" > /tmp/d1-base.log 2>&1 || { echo "BASE MIGRATION FAILED: $f"; tail -3 /tmp/d1-base.log; }
done

node test/fake-upstream.mjs > /tmp/fake-upstream.log 2>&1 &
echo $! > /tmp/fake-upstream.pid

npx wrangler dev --local --port 8787 > /tmp/suly-wrangler.log 2>&1 &
echo $! > /tmp/suly-wrangler.pid

for i in $(seq 1 60); do
  sleep 1
  if curl -s -o /dev/null http://127.0.0.1:8787/healthz; then break; fi
done
if ! curl -s -o /dev/null http://127.0.0.1:8787/healthz; then
  echo "SERVER DID NOT START"
  tail -30 /tmp/suly-wrangler.log
  exit 1
fi

NOW=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
q() { npx wrangler d1 execute DB --local --command "$1" > /tmp/d1.log 2>&1 || { echo "D1 FAILED: $2"; tail -3 /tmp/d1.log; }; }

# أدمن مبدئي (بالأعمدة الأساسية بس) عشان نطبّق الهيكل من التطبيق نفسه
q "INSERT OR REPLACE INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at) VALUES ('usr_admin_test','admin-test@suly.test','Admin','x','admin','active',0,0,'$NOW','$NOW')" "admin user"

node test/mk-session.mjs usr_admin_test > /dev/null
ADMIN="$(cat /tmp/.demo_cookie)"

echo "== apply schema from the app =="
curl -s -o /tmp/schema.out -w "%{http_code}\n" -X POST -H "cookie: $ADMIN" http://127.0.0.1:8787/ctrl-test-local-2026/schema

q "INSERT OR REPLACE INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at, email_verified_at, session_epoch, spent_micros) VALUES ('usr_a_test','a-test@suly.test','A','x','user','active',8621,0,'$NOW','$NOW','$NOW',0,0)" "user A"
q "INSERT OR REPLACE INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at, email_verified_at, session_epoch, spent_micros) VALUES ('usr_b_test','b-test@suly.test','B','x','user','active',1724138,0,'$NOW','$NOW','$NOW',0,0)" "user B"

mint() {
  node test/mk-session.mjs "$1" > /dev/null
  cat /tmp/.demo_cookie
}

export ADMIN_COOKIE="$ADMIN"
export ADMIN_BASE="/ctrl-test-local-2026"
export USER_A_COOKIE="$(mint usr_a_test)"
export USER_B_COOKIE="$(mint usr_b_test)"

node test/pricing.mjs
RC=$?

echo "=== latest requests ==="
npx wrangler d1 execute DB --local --json --command "SELECT model, cost_micros, target_label, target_id, prompt_tokens, completion_tokens FROM requests ORDER BY created_at DESC LIMIT 8" 2>/dev/null | grep -v "^\s*$" | tail -c 1800
echo
echo "=== targets ==="
npx wrangler d1 execute DB --local --json --command "SELECT model_name, upstream, sell_in_egp, sell_out_egp, enabled FROM model_targets" 2>/dev/null | grep -v "^\s*$" | tail -c 900

exit $RC
