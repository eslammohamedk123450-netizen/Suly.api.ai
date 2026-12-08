#!/usr/bin/env bash
# اختبار محلي لتغييرات البريد: فرع "البريد موجود" في التسجيل، و/forgot، ونص صفحة التأكيد.
set -u
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false CI=1

pkill -f "wrangler dev" 2>/dev/null || true
sleep 1
rm -rf .wrangler

for f in migrations/*.sql; do
  npx wrangler d1 execute DB --local --config wrangler.dev.toml --file="$f" > /tmp/d1.log 2>&1 || { echo "MIGRATION FAILED: $f"; tail -3 /tmp/d1.log; }
done

# الجداول اللي التطبيق بيعملها لوحده في الإنتاج (rate_limits/login_fails) — محليًا بنعملها هنا.
npx wrangler d1 execute DB --local --config wrangler.dev.toml --command "CREATE TABLE IF NOT EXISTS login_fails (key TEXT PRIMARY KEY, count INTEGER DEFAULT 0, first_at TEXT, last_at TEXT)" >/dev/null 2>&1
npx wrangler d1 execute DB --local --config wrangler.dev.toml --command "CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER DEFAULT 0, window_start TEXT)" >/dev/null 2>&1

npx wrangler d1 execute DB --local --config wrangler.dev.toml --command "INSERT INTO settings (key, value) VALUES ('signup_open','1') ON CONFLICT(key) DO UPDATE SET value='1'" >/dev/null 2>&1

npx wrangler dev --local --port 8787 --config wrangler.dev.toml --var RESEND_API_KEY:re_fake_for_tests > /tmp/dev.log 2>&1 &
echo $! > /tmp/dev.pid
for i in $(seq 1 45); do sleep 1; curl -s -o /dev/null http://127.0.0.1:8787/healthz && break; done
curl -s -o /dev/null http://127.0.0.1:8787/healthz || { echo "SERVER DID NOT START"; tail -20 /tmp/dev.log; exit 1; }

B=http://127.0.0.1:8787
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
pass=0; fail=0
ok()   { echo "PASS  $1"; pass=$((pass+1)); }
bad()  { echo "FAIL  $1"; fail=$((fail+1)); }
chk()  { if [ "$2" = "1" ]; then ok "$1"; else bad "$1"; fi; }

E="probe$(date +%s)@suly.test"
J=/tmp/cj.txt; rm -f $J

# 1) تسجيل جديد — الإرسال بيفشل (مفتاح وهمي) فلازم يظهر خطأ حقيقي مش "الكود في البريد"
r=$(curl -sS -A "$UA" -c $J -o /dev/null -w '%{http_code}|%{redirect_url}' -X POST $B/signup -H 'content-type: application/x-www-form-urlencoded' --data-urlencode "email=$E" --data-urlencode "password=TestPass12345" --data-urlencode "name=Probe")
chk "signup new: 303" "$([ "${r%%|*}" = "303" ] && echo 1)"
chk "signup new: redirect says send failed (err=, no sent=1)" "$(echo "${r#*|}" | grep -q 'err=' && ! echo "${r#*|}" | grep -q 'sent=1' && echo 1)"
page=$(curl -sS -A "$UA" -b $J $B/verify)
chk "verify page does not claim 'بعتنا كود'" "$(echo "$page" | grep -q 'بعتنا كود ٦ أرقام' && echo 0 || echo 1)"
chk "verify page shows the honest error" "$(echo "$page" | grep -q 'الكود مش اتبعت' && echo 1)"

# 2) نفس البريد بنفس كلمة السر — لازم يدخّله ويبعت كود (هنا الإرسال بيفشل، بس الجلسة بتتعمل)
r=$(curl -sS -A "$UA" -c $J -o /dev/null -w '%{http_code}|%{redirect_url}' -X POST $B/signup -H 'content-type: application/x-www-form-urlencoded' --data-urlencode "email=$E" --data-urlencode "password=TestPass12345" --data-urlencode "name=Probe")
chk "signup existing+right password: 303 to /verify" "$([ "${r%%|*}" = "303" ] && echo "${r#*|}" | grep -q '/verify' && echo 1)"
chk "signup existing+right password: session cookie set" "$(grep -q suly_session $J && echo 1)"

# 3) نفس البريد بكلمة سر غلط — رسالة صادقة، من غير أي وعد بإرسال
r=$(curl -sS -A "$UA" -o /tmp/wrong.html -w '%{http_code}' -X POST $B/signup -H 'content-type: application/x-www-form-urlencoded' --data-urlencode "email=$E" --data-urlencode "password=WrongPass12345" --data-urlencode "name=Probe")
chk "signup existing+wrong password: 200" "$([ "$r" = "200" ] && echo 1)"
chk "signup existing+wrong password: no 'كود التأكيد في بريدك' claim" "$(grep -q 'هتلاقي كود التأكيد في بريدك' /tmp/wrong.html && echo 0 || echo 1)"
chk "signup existing+wrong password: points to login" "$(grep -q 'سجّل دخول من صفحة الدخول' /tmp/wrong.html && echo 1)"

# 4) /forgot لبريد مش موجود — نفس الرد، مفيش 500
r=$(curl -sS -A "$UA" -o /dev/null -w '%{http_code}|%{redirect_url}' -X POST $B/forgot -H 'content-type: application/x-www-form-urlencoded' --data-urlencode "email=nobody$(date +%s)@nope-zz.test")
chk "/forgot unknown: 303 to /reset" "$([ "${r%%|*}" = "303" ] && echo "${r#*|}" | grep -q '/reset' && echo 1)"

# 5) /forgot 7 مرات — لازم 429 بعد 5، ومفيش 500 خالص
codes=""
for i in $(seq 1 7); do
  c=$(curl -sS -A "$UA" -o /dev/null -w '%{http_code}' -X POST $B/forgot -H 'content-type: application/x-www-form-urlencoded' --data-urlencode "email=loop$i@loop-zz.test")
  codes="$codes $c"
done
chk "/forgot burst: no 500 (got:$codes)" "$(echo "$codes" | grep -q 500 && echo 0 || echo 1)"
chk "/forgot burst: 429 kicks in" "$(echo "$codes" | grep -q 429 && echo 1)"

# 6) الصفحات الأساسية
for p in / /login /signup /forgot /docs /healthz; do
  c=$(curl -sS -A "$UA" -b $J -o /dev/null -w '%{http_code}' "$B$p")
  chk "GET $p -> 200 (got $c)" "$([ "$c" = "200" ] && echo 1)"
done

# 7) الدخول بكلمة السر
r=$(curl -sS -A "$UA" -c /tmp/cj2.txt -o /dev/null -w '%{http_code}|%{redirect_url}' -X POST $B/login -H 'content-type: application/x-www-form-urlencoded' --data-urlencode "email=$E" --data-urlencode "password=TestPass12345")
chk "login unverified user -> 303 /verify" "$([ "${r%%|*}" = "303" ] && echo "${r#*|}" | grep -q '/verify' && echo 1)"
chk "login sets session" "$(grep -q suly_session /tmp/cj2.txt && echo 1)"

# 9) /verify/resend — الإرسال بيفشل فلازم err من غير sent=1
r=$(curl -sS -A "$UA" -b $J -o /dev/null -w '%{http_code}|%{redirect_url}' -X POST $B/verify/resend)
chk "/verify/resend: err= without sent=1" "$(echo "${r#*|}" | grep -q 'err=' && ! echo "${r#*|}" | grep -q 'sent=1' && echo 1)"

echo "-----"
echo "pass=$pass fail=$fail"
pkill -f "wrangler dev" 2>/dev/null || true
[ "$fail" = "0" ]
