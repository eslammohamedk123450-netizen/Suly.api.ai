#!/usr/bin/env bash
# Live proof against the deployed gateway. Prints status codes and non-secret facts only.
set -uo pipefail
BASE="${1:-https://api.suly.cloud}"
cd /tmp/suly-api || exit 1
TMP=/tmp/liveproof
mkdir -p "$TMP"
chmod 700 "$TMP"

RES=()
if ! getent hosts api.suly.cloud >/dev/null 2>&1; then RES=(--resolve api.suly.cloud:443:104.21.5.57); fi

ADMIN_EMAIL="eslammohamedk123450@gmail.com"
DEMO_EMAIL="demo@suly.cloud"

[ -f .admin_pw ] || { openssl rand -base64 24 | tr -d '\n' > .admin_pw; chmod 600 .admin_pw; }
[ -f .demo_pw ] || { openssl rand -base64 18 | tr -d '\n' > .demo_pw; chmod 600 .demo_pw; }

echo "### 0 healthz"
curl "${RES[@]}" -s -o /dev/null -w 'healthz %{http_code}\n' "$BASE/healthz"
curl "${RES[@]}" -s -o /dev/null -w 'landing %{http_code}\n' "$BASE/"
curl "${RES[@]}" -s -o /dev/null -w 'setup-page %{http_code}\n' "$BASE/setup"
curl "${RES[@]}" -s -o /dev/null -w 'docs %{http_code}\n' "$BASE/docs"

SETUPTOK=$(cat .setup_token); ADMINPW=$(cat .admin_pw); DEMOPW=$(cat .demo_pw)
echo "### 1 admin setup"
code=$(curl "${RES[@]}" -s -o "$TMP/setup.html" -w '%{http_code}' -c "$TMP/admin.jar" \
  -X POST "$BASE/setup" \
  --data-urlencode "setup_token=$SETUPTOK" \
  --data-urlencode "email=$ADMIN_EMAIL" \
  --data-urlencode "name=Suly Admin" \
  --data-urlencode "password=$ADMINPW")
echo "setup POST -> $code"
grep -o 'رمز الإعداد غلط\|اتقفل\|invalid\|error' "$TMP/setup.html" | head -3

echo "### 2 admin page"
curl "${RES[@]}" -s -b "$TMP/admin.jar" -o "$TMP/admin.html" -w 'admin GET -> %{http_code}\n' "$BASE/admin"

echo "### 3 invite code"
curl "${RES[@]}" -s -b "$TMP/admin.jar" -o /dev/null -D "$TMP/invite.hdr" -w 'invite POST -> %{http_code}\n' \
  -X POST "$BASE/admin/invites" --data-urlencode "note=live proof" --data-urlencode "max_uses=5"
INVITE=$(grep -i '^location:' "$TMP/invite.hdr" | grep -o 'invite=[A-Z0-9]*' | cut -d= -f2)
echo "invite code: ${INVITE:-MISSING}"

echo "### 4 signup"
code=$(curl "${RES[@]}" -s -o "$TMP/signup.html" -w '%{http_code}' -c "$TMP/user.jar" \
  -X POST "$BASE/signup" \
  --data-urlencode "email=$DEMO_EMAIL" \
  --data-urlencode "name=Demo User" \
  --data-urlencode "invite=$INVITE" \
  --data-urlencode "password=$DEMOPW")
echo "signup POST -> $code"

echo "### 5 find user id"
USER_ID=$(curl "${RES[@]}" -s -b "$TMP/admin.jar" "$BASE/admin" | grep -o "/admin/users/usr_[A-Za-z0-9]*/balance" | head -1 | sed 's#/admin/users/##; s#/balance##')
echo "user id: ${USER_ID:-MISSING}"

echo "### 6 admin balance + cap"
curl "${RES[@]}" -s -b "$TMP/admin.jar" -o /dev/null -w 'balance POST -> %{http_code}\n' \
  -X POST "$BASE/admin/users/$USER_ID/balance" --data-urlencode "amount=5"
curl "${RES[@]}" -s -b "$TMP/admin.jar" -o /dev/null -w 'cap POST -> %{http_code}\n' \
  -X POST "$BASE/admin/users/$USER_ID/cap" --data-urlencode "cap=1"

echo "### 7 api key"
curl "${RES[@]}" -s -b "$TMP/user.jar" -o "$TMP/dash.html" -w 'key POST -> %{http_code}\n' -X POST "$BASE/dashboard/key"
KEY=$(grep -oE 'suly-sk-[A-Za-z0-9_-]+' "$TMP/dash.html" | head -1)
echo "key prefix: $(printf '%s' "$KEY" | cut -c1-12)... (len ${#KEY})"
printf '%s' "$KEY" > "$TMP/key"
chmod 600 "$TMP/key"

echo "### 8 models"
curl "${RES[@]}" -s -H "Authorization: Bearer $KEY" "$BASE/v1/models" | head -c 400; echo
curl "${RES[@]}" -s -H "Authorization: Bearer $KEY" "$BASE/v1/me" | head -c 300; echo

echo "### 9 completions"
for M in suly-onyx suly-apex; do
  echo "--- $M"
  curl "${RES[@]}" -s -w '\nHTTP %{http_code} in %{time_total}s\n' -X POST "$BASE/v1/chat/completions" \
    -H "Authorization: Bearer $KEY" -H 'content-type: application/json' \
    -d "{\"model\":\"$M\",\"messages\":[{\"role\":\"user\",\"content\":\"Say hello in one short sentence.\"}],\"max_tokens\":64}" \
    | head -c 900
  echo
done

echo "### 10 balance after"
curl "${RES[@]}" -s -H "Authorization: Bearer $KEY" "$BASE/v1/me" | head -c 300; echo
curl "${RES[@]}" -s -b "$TMP/user.jar" -o "$TMP/usage.html" -w 'usage page -> %{http_code}\n' "$BASE/usage"
grep -c 'suly-onyx\|suly-apex' "$TMP/usage.html"
