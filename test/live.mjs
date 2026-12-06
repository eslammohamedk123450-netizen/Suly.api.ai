// اختبار حقيقي ضد مزوّد فعلي: بيتأكد إن الرد جه من المزوّد، والرصيد قل بالحساب الصح، والطلب اتسجل.
const BASE = process.env.BASE || "http://127.0.0.1:8787";
const results = [];
let fail = 0;
function ok(name, cond, extra = "") {
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && extra ? " — " + extra : ""}`);
  if (!cond) fail++;
}
function ck(res) {
  const m = (res.headers.get("set-cookie") || "").match(/suly_session=([^;]+)/);
  return m ? `suly_session=${m[1]}` : null;
}
async function req(p, { method = "GET", cookie = null, body = null, bearer = null, timeoutMs = 75000 } = {}) {
  const h = {};
  if (cookie) h.cookie = cookie;
  if (bearer) h.authorization = `Bearer ${bearer}`;
  let b;
  if (body instanceof URLSearchParams) { h["content-type"] = "application/x-www-form-urlencoded"; b = body.toString(); }
  else if (body) { h["content-type"] = "application/json"; b = JSON.stringify(body); }
  const r = await fetch(BASE + p, { method, headers: h, body: b, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  return { r, status: r.status, text: await r.text(), cookie: ck(r), loc: r.headers.get("location") || "" };
}

const stamp = Date.now();
const adminEmail = `admin${stamp}@suly.test`;
const userEmail = `live${stamp}@suly.test`;
const pw = "LivePass12345";

let x = await req("/setup", { method: "POST", body: new URLSearchParams({ email: adminEmail, password: pw, name: "Admin" }) });
const adminCookie = x.cookie;
ok("إنشاء حساب الأدمن", x.status === 303, `status=${x.status}`);
x = await req("/admin/invites", { method: "POST", cookie: adminCookie, body: new URLSearchParams({ note: "live", max_uses: "3" }) });
const invite = decodeURIComponent((x.loc.match(/invite=([^&]+)/) || [])[1] || "");
x = await req("/signup", { method: "POST", body: new URLSearchParams({ email: userEmail, password: pw, name: "Live User", invite }) });
const userCookie = x.cookie;
ok("تسجيل مستخدم بكود دعوة", x.status === 303);
x = await req("/dashboard/key", { method: "POST", cookie: userCookie });
const apiKey = (x.text.match(/sk-suly-[A-Za-z0-9]{20,}/) || [])[0];
ok("توليد مفتاح", !!apiKey);
const admin = await req("/admin", { cookie: adminCookie });
const row = admin.text.split("<tr>").find((t) => t.includes(userEmail)) || "";
const uid = (row.match(/usr_[a-z0-9]+/) || [])[0];
await req(`/admin/users/${uid}/balance`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ amount: "1" }) });

const modelsRes = await req("/v1/models", { bearer: apiKey });
const modelList = JSON.parse(modelsRes.text).data;
console.log("models exposed:", modelList.map((m) => m.id).join(", "));

for (const m of modelList) {
  const before = JSON.parse((await req("/v1/me", { bearer: apiKey })).text);
  const started = Date.now();
  let r;
  try {
    r = await req("/v1/chat/completions", {
      method: "POST",
      bearer: apiKey,
      body: { model: m.id, messages: [{ role: "user", content: "Reply with exactly one short sentence: what is 2+2?" }] },
    });
  } catch (e) {
    ok(`${m.id}: رد ناجح`, false, `client timeout/error: ${e.message}`);
    continue;
  }
  const ms = Date.now() - started;
  const after = JSON.parse((await req("/v1/me", { bearer: apiKey })).text);
  const deltaMicros = Math.round((before.balance_usd - after.balance_usd) * 1e6);
  if (r.status !== 200) {
    ok(`${m.id}: رد ناجح 200`, false, `status=${r.status} ${r.text.slice(0, 240)}`);
    ok(`${m.id}: طلب فاشل ما خصمش رصيد`, deltaMicros === 0, `delta=${deltaMicros}`);
    console.log(`${m.id} | ${ms}ms | FAILED status=${r.status} | balance unchanged=${deltaMicros === 0}`);
    continue;
  }
  const data = JSON.parse(r.text);
  const text = data?.choices?.[0]?.message?.content || "";
  const u = data.usage || {};
  ok(`${m.id}: رد ناجح 200`, true);
  ok(`${m.id}: نص حقيقي من المزوّد`, text.trim().length > 0, JSON.stringify(text).slice(0, 100));
  ok(`${m.id}: اسم الموديل بتاعنا في الرد`, data.model === m.id, data.model);
  ok(`${m.id}: فيه usage`, u.prompt_tokens > 0 && u.completion_tokens > 0);
  const expectedMicros = Math.round(u.prompt_tokens * m.pricing.input_per_million_usd + u.completion_tokens * m.pricing.output_per_million_usd);
  const chargedMicros = Math.round(u.cost_usd * 1e6);
  ok(`${m.id}: الخصم = التكلفة المحسوبة`, Math.abs(chargedMicros - expectedMicros) <= 1, `charged=${chargedMicros} expected=${expectedMicros}`);
  ok(`${m.id}: الرصيد قل بنفس المبلغ`, deltaMicros === chargedMicros, `delta=${deltaMicros} charged=${chargedMicros}`);
  console.log(`${m.id} | ${ms}ms | in=${u.prompt_tokens} out=${u.completion_tokens} | charged=$${(chargedMicros / 1e6).toFixed(6)} | balance=$${after.balance_usd.toFixed(6)} | ${text.replace(/\s+/g, " ").slice(0, 90)}`);
}

const usage = await req("/usage", { cookie: userCookie });
ok("صفحة الاستخدام 200", usage.status === 200);
ok("الاستخدام فيها أسماء موديلاتنا", usage.text.includes("suly-onyx"));
const money = [...usage.text.matchAll(/\$0\.\d{4}/g)].map((m) => m[0]);
ok("الاستخدام فيها تكلفة غير صفر", money.some((n) => n !== "$0.0000"), money.join(","));
const rows = (usage.text.match(/<tr>/g) || []).length;
console.log("usage page table rows:", rows);

console.log("\n" + results.join("\n"));
console.log(`\n${results.length - fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
