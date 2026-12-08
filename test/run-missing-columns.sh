#!/usr/bin/env bash
# يحاكي حالة الإنتاج قبل النشر: الأعمدة الجديدة مش موجودة، وبعد أول لمسة من التطبيق لازم تتضاف لوحدها.
set -u
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1

q() { npx wrangler d1 execute DB --local --command "$1" > /tmp/d1.log 2>&1 && echo "ok: $2" || { echo "FAIL: $2"; tail -3 /tmp/d1.log; }; }

q "DROP INDEX IF EXISTS idx_requests_target" "drop index"
q "ALTER TABLE requests DROP COLUMN target_id" "drop requests.target_id"
q "ALTER TABLE model_targets DROP COLUMN sell_in_egp" "drop sell_in"
q "ALTER TABLE model_targets DROP COLUMN sell_out_egp" "drop sell_out"
q "DELETE FROM settings WHERE key = 'target_pricing_v1'" "clear marker"

node test/mk-session.mjs usr_admin_test > /dev/null
COOKIE="$(cat /tmp/.demo_cookie)"

echo "== before =="
npx wrangler d1 execute DB --local --command "PRAGMA table_info(requests)" 2>/dev/null | grep -c target_id

echo "== touch the admin models page =="
curl -s -o /dev/null -w "%{http_code}\n" -H "cookie: $COOKIE" http://127.0.0.1:8787/ctrl-test-local-2026/models

echo "== after =="
npx wrangler d1 execute DB --local --command "PRAGMA table_info(requests)" 2>/dev/null | grep -c target_id
npx wrangler d1 execute DB --local --command "PRAGMA table_info(model_targets)" 2>/dev/null | grep -c sell_in_egp
npx wrangler d1 execute DB --local --command "SELECT value FROM settings WHERE key = 'target_pricing_v1'" 2>/dev/null | grep -c target_pricing_v1
npx wrangler d1 execute DB --local --command "SELECT model_name, upstream, sell_in_egp, sell_out_egp FROM model_targets" 2>/dev/null | grep -E "sell_in_egp|model_name" | head -5
