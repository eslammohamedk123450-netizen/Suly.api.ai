#!/usr/bin/env bash
# اختبار تنظيف الحسابات غير الموثّقة: سيرفر محلي على قاعدة نضيفة، وحسابات مزراعة بتواريخ مختلفة.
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
now_s=$(date -u +%s)
d10=$(date -u -d "@$((now_s - 10*86400))" +%Y-%m-%dT%H:%M:%S.000Z)
d6=$(date -u -d "@$((now_s - 6*86400 - 12*3600))" +%Y-%m-%dT%H:%M:%S.000Z)
q() { npx wrangler d1 execute DB --local --command "$1" > /tmp/d1.log 2>&1 || { echo "D1 FAILED: $2"; tail -5 /tmp/d1.log; }; }

q "INSERT OR REPLACE INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at) VALUES ('usr_admin_test','admin-test@suly.test','Admin','x','admin','active',0,0,'$NOW','$NOW')" "admin user"
q "INSERT OR REPLACE INTO settings (key,value) VALUES ('signup_open','1')" "signup_open"

node test/mk-session.mjs usr_admin_test > /dev/null
ADMIN="$(cat /tmp/.demo_cookie)"
echo "== apply schema from the app =="
curl -s -o /tmp/schema.out -w "%{http_code}\n" -X POST -H "cookie: $ADMIN" http://127.0.0.1:8787/ctrl-test-local-2026/schema

# حساب قديم غير موثّق، رصيد صفر، بدون طلبات، ومسجّل قبل اليوم → مستثنى في الوضع الافتراضي
q "INSERT INTO users (id,email,name,password_hash,role,status,balance_micros,daily_cap_micros,created_at,updated_at) VALUES ('usr_prelaunch','prelaunch-unverified@suly.test','Old','x','user','active',0,0,'$d10','$d10')" "prelaunch"
# حساب جديد لسه اتسجل → لازم يفضل
q "INSERT INTO users (id,email,name,password_hash,role,status,balance_micros,daily_cap_micros,created_at,updated_at) VALUES ('usr_fresh','fresh-unverified@suly.test','Fresh','x','user','active',0,0,'$NOW','$NOW')" "fresh"
# قديم وعليه رصيد → لازم يفضل
q "INSERT INTO users (id,email,name,password_hash,role,status,balance_micros,daily_cap_micros,created_at,updated_at) VALUES ('usr_rich','rich-unverified@suly.test','Rich','x','user','active',5000000,0,'$d10','$d10')" "rich"
# أدمن غير موثّق → ممنوع يتمسح
q "INSERT INTO users (id,email,name,password_hash,role,status,balance_micros,daily_cap_micros,created_at,updated_at) VALUES ('usr_boss','boss-unverified@suly.test','Boss','x','admin','active',0,0,'$d10','$d10')" "boss"
# قديم وعمل طلب واحد → لازم يفضل
q "INSERT INTO users (id,email,name,password_hash,role,status,balance_micros,daily_cap_micros,created_at,updated_at) VALUES ('usr_used','used-unverified@suly.test','Used','x','user','active',0,0,'$d10','$d10')" "used"
q "INSERT INTO requests (id,user_id,day,model,prompt_tokens,completion_tokens,cost_micros,status,latency_ms,created_at) VALUES ('req_used','usr_used','2026-12-01','test',10,10,0,200,100,'$NOW')" "used request"
# عدّى ٦ أيام ونص → يستحق تذكير النهارده، مش حذف
q "INSERT INTO users (id,email,name,password_hash,role,status,balance_micros,daily_cap_micros,created_at,updated_at) VALUES ('usr_rem','remind-unverified@suly.test','Remind','x','user','active',0,0,'$d6','$d6')" "remind"

export ADMIN_COOKIE="$ADMIN"
export ADMIN_BASE="/ctrl-test-local-2026"
echo "== phase 1: القاعدة الافتراضية (استثناء المسجّلين قبل ٩ ديسمبر) =="
PHASE=default node test/unverified.mjs
RC1=$?
echo "== phase 2: نقل الاستثناء لتاريخ قديم فالقاعدة تشتغل على الحسابات القديمة =="
q "INSERT OR REPLACE INTO settings (key,value) VALUES ('unverified_exempt_before','2026-01-01T00:00:00.000Z')" "exempt override"
PHASE=open node test/unverified.mjs
RC2=$?
RC=$(( RC1 + RC2 ))
echo "== admin_log =="
npx wrangler d1 execute DB --local --json --command "SELECT action, target_id, detail FROM admin_log ORDER BY created_at DESC LIMIT 5" 2>/dev/null | tail -c 700
echo
echo "== users left =="
npx wrangler d1 execute DB --local --json --command "SELECT id, email, email_verified_at IS NULL AS unverified FROM users ORDER BY created_at" 2>/dev/null | tail -c 900
exit $RC
