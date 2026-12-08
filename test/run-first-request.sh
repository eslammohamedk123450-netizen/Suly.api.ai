#!/usr/bin/env bash
# محاكاة أول طلب على الإنتاج بعد النشر: الأعمدة الجديدة مش موجودة، وأول طلب /v1 لازم يشتغل
# ويضيف الأعمدة ويبذر الأسعار من غير أي تدخّل.
set -u
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1

q() { npx wrangler d1 execute DB --local --command "$1" > /tmp/d1.log 2>&1 && echo "ok: $2" || { echo "skip: $2"; }; }

q "DROP INDEX IF EXISTS idx_requests_target" "drop index"
q "ALTER TABLE requests DROP COLUMN target_id" "drop requests.target_id"
q "DELETE FROM settings WHERE key = 'target_pricing_v1'" "clear marker"

pkill -f "wrangler dev" 2>/dev/null || true
sleep 2
npx wrangler dev --local --port 8787 > /tmp/suly-wrangler.log 2>&1 &
for i in $(seq 1 40); do sleep 1; curl -s -o /dev/null http://127.0.0.1:8787/healthz && break; done

node test/mk-session.mjs usr_b_test > /dev/null
COOKIE="$(cat /tmp/.demo_cookie)"
KEY=$(curl -s -X POST -H "cookie: $COOKIE" -H "x-keys-dialog: 1" -d "label=first-request" http://127.0.0.1:8787/keys/create | python3 -c "import json,sys; print(json.load(sys.stdin).get('key',''))")
echo "key: ${KEY:0:7}..."

CODE=$(curl -s -o /tmp/chat.json -w "%{http_code}" -X POST -H "authorization: Bearer $KEY" -H "content-type: application/json" \
  -d '{"model":"suly-apex-5","messages":[{"role":"user","content":"قول OK"}],"max_tokens":50}' \
  http://127.0.0.1:8787/v1/chat/completions)
echo "chat status: $CODE"
head -c 300 /tmp/chat.json
echo
echo "== columns now =="
npx wrangler d1 execute DB --local --command "PRAGMA table_info(requests)" 2>/dev/null | grep -c target_id
echo "== last request row =="
npx wrangler d1 execute DB --local --command "SELECT model, cost_micros, target_id FROM requests ORDER BY created_at DESC LIMIT 1" 2>/dev/null | grep -E "cost_micros|target_id" | head -4
echo "== seeded target prices =="
npx wrangler d1 execute DB --local --command "SELECT upstream, sell_in_egp, sell_out_egp FROM model_targets" 2>/dev/null | grep -E "sell_in_egp|upstream" | head -4
