#!/usr/bin/env bash
# اختبار التقييد والحذف المؤجل: سيرفر محلي على قاعدة نضيفة، الهيكل من التطبيق نفسه.
set -u
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1
pkill -f "wrangler dev" 2>/dev/null || true
sleep 1
rm -rf .wrangler
printf 'SESSION_SECRET=local-test-secret-not-for-production-0123456789\nSECRETS_KEY=local-dev-secrets-key-0123456789abcdef\nADMIN_PATH=ctrl-test-local-2026\n' > .dev.vars
printf 'local-test-secret-not-for-production-0123456789' > .session_secret
for f in migrations/0001_init.sql migrations/0002_google.sql migrations/0003_api_keys_label.sql migrations/0004_invites.sql migrations/0005_billing_referrals.sql migrations/0005_request_key.sql migrations/0006_email_codes.sql; do
  npx wrangler d1 execute DB --local --file="$f" > /tmp/d1-base.log 2>&1 || { echo "BASE MIGRATION FAILED: $f"; tail -3 /tmp/d1-base.log; }
done
npx wrangler dev --local --port 8787 > /tmp/suly-wrangler.log 2>&1 &
for i in $(seq 1 60); do sleep 1; if curl -s -o /dev/null http://127.0.0.1:8787/healthz; then break; fi; done
if ! curl -s -o /dev/null http://127.0.0.1:8787/healthz; then echo "SERVER DID NOT START"; tail -20 /tmp/suly-wrangler.log; exit 1; fi
NOW=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
q() { npx wrangler d1 execute DB --local --command "$1" > /tmp/d1.log 2>&1 || { echo "D1 FAILED: $2"; tail -3 /tmp/d1.log; }; }
q "INSERT OR REPLACE INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at) VALUES ('usr_admin_test','admin-test@suly.test','Admin','x','admin','active',0,0,'$NOW','$NOW')" "admin user"
npx wrangler d1 execute DB --local --command "INSERT OR REPLACE INTO settings (key,value) VALUES ('signup_open','1')" > /tmp/d1.log 2>&1 || { echo "D1 settings failed"; tail -3 /tmp/d1.log; }
node test/mk-session.mjs usr_admin_test > /dev/null
ADMIN="$(cat /tmp/.demo_cookie)"
echo "== apply schema from the app =="
curl -s -o /tmp/schema.out -w "%{http_code}\n" -X POST -H "cookie: $ADMIN" http://127.0.0.1:8787/ctrl-test-local-2026/schema
echo "== columns =="
npx wrangler d1 execute DB --local --json --command "PRAGMA table_info(users)" 2>/dev/null | grep -o '"name": *"[a-z_]*"' | tr '\n' ' '; echo
export ADMIN_COOKIE="$ADMIN"
export ADMIN_BASE="/ctrl-test-local-2026"
node test/account.mjs
RC=$?
echo "== admin_log =="
npx wrangler d1 execute DB --local --json --command "SELECT action, detail FROM admin_log ORDER BY created_at DESC LIMIT 6" 2>/dev/null | tail -c 900
exit $RC
