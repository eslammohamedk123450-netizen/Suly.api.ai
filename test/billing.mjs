// اختبار صفحة الرصيد والشحن وصفحة الدعوات ضد السيرفر المحلي.
// بيتشغّل بـ: npm run test:billing  (أو bash test/run.sh test/billing.mjs)
const BASE = process.env.BASE || "http://127.0.0.1:8787";
let pass = 0,
  fail = 0;
const results = [];

function ok(name, cond, extra = "") {
  if (cond) {
    pass++;
    results.push(`PASS  ${name}`);
  } else {
    fail++;
    results.push(`FAIL  ${name}${extra ? " — " + extra : ""}`);
  }
}

function getCookie(res) {
  const sc = res.headers.get("set-cookie") || "";
  const m = sc.match(/suly_session=([^;]+)/);
  return m ? `suly_session=${m[1]}` : null;
}

async function req(path, { method = "GET", cookie = null, body = null, bearer = null, redirect = "manual" } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  let payload;
  if (body instanceof URLSearchParams) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    payload = body.toString();
  } else if (body) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload, redirect });
  const text = await res.text();
  return { res, text, status: res.status, location: res.headers.get("location") || "", cookie: getCookie(res) };
}

const stamp = Date.now();
const password = "TestPass12345";
const adminEmail = `admin${stamp}@suly.test`;
const userEmail = `billing${stamp}@suly.test`;

// 1) حساب الإدارة
let r = await req("/setup", { method: "POST", body: new URLSearchParams({ email: adminEmail, password, name: "Admin" }) });
ok("POST /setup 303", r.status === 303, `status=${r.status} ${r.text.slice(0, 120)}`);
const adminCookie = r.cookie;

// 2) كود الدعوة الشخصي بتاع الأدمن
r = await req("/referrals", { cookie: adminCookie });
const inviteCode = (r.text.match(/data-copy="([A-Z0-9]{8})"/) || [])[1] || "";
ok("كود دعوة شخصي اتولد", /^[A-Z0-9]{8}$/.test(inviteCode), inviteCode);

// 3) مستخدم بيسجّل بالكود
r = await req("/signup", {
  method: "POST",
  body: new URLSearchParams({ email: userEmail, password, name: "Billing User", invite: inviteCode }),
});
ok("POST /signup 303", r.status === 303, `status=${r.status} ${r.text.slice(0, 120)}`);
const userCookie = r.cookie;

// 4) صفحة الرصيد
r = await req("/billing", { cookie: userCookie });
ok("GET /billing 200", r.status === 200, `status=${r.status}`);
ok("الصفحة بالعربي فيها عنوان الرصيد", r.text.includes("الرصيد والشحن"));
ok("فيها جنيه مصري", r.text.includes("ج.م"));
ok("مفيش علامة دولار في الصفحة", !r.text.includes("$"));
ok("فيها الباكدجات", r.text.includes("/billing/topup") && r.text.includes("egp-250"));
ok("الرصيد صفر في الأول", r.text.includes("0.00"));
ok("فيها قسم الحد اليومي", r.text.includes("الحد اليومي"));
ok("فيها آخر العمليات", r.text.includes("آخر ١٠ عمليات"));

// 5) طلب شحن
r = await req("/billing/topup", { method: "POST", cookie: userCookie, body: new URLSearchParams({ package: "egp-250" }) });
ok("POST /billing/topup 303", r.status === 303, `status=${r.status} ${r.text.slice(0, 120)}`);
ok("التحويل لصفحة الرصيد", r.location.startsWith("/billing"), r.location);

r = await req("/billing", { cookie: userCookie });
ok("حالة الطلب المعلق ظاهرة", r.text.includes("طلب شحن قيد المراجعة") && r.text.includes("مستني موافقة الإدارة"));
ok("مبلغ الطلب 250", r.text.includes("250"));
ok("الرصيد لسه ما اتغيرش", r.text.includes("0.00"));

// 6) طلب تاني وهو معلق مرفوض
r = await req("/billing/topup", { method: "POST", cookie: userCookie, body: new URLSearchParams({ package: "egp-100" }) });
ok("طلب تاني وهو معلق مرفوض", r.location.includes("err="), r.location);

// 7) الأدمن بيشوف الطلب
r = await req("/admin", { cookie: adminCookie });
ok("GET /admin 200", r.status === 200);
ok("قسم طلبات الشحن موجود", r.text.includes("طلبات شحن الرصيد"));
ok("الطلب ظاهر عند الأدمن", r.text.includes(userEmail));
const topupId = (r.text.match(/\/admin\/topups\/(top_[a-z0-9]+)\/approve/) || [])[1] || "";
ok("لقينا id الطلب", /^top_/.test(topupId), topupId);

// 8) الموافقة
r = await req(`/admin/topups/${topupId}/approve`, { method: "POST", cookie: adminCookie });
ok("POST موافقة 303", r.status === 303, `status=${r.status}`);
ok("رسالة الموافقة", decodeURIComponent(r.location).includes("تمت الموافقة"), r.location);

r = await req("/billing", { cookie: userCookie });
ok("الرصيد بقى 250 ج.م", r.text.includes("250.00"), r.text.slice(0, 200));
ok("مفيش طلب معلق بعد الموافقة", !r.text.includes("طلب شحن قيد المراجعة"));

// 9) الموافقة التانية ما بتضاعفش الرصيد
r = await req(`/admin/topups/${topupId}/approve`, { method: "POST", cookie: adminCookie });
ok("موافقة تانية مرفوضة", r.location.includes("err="), r.location);
r = await req("/billing", { cookie: userCookie });
ok("الرصيد ما اتضاعفش", r.text.includes("250.00") && !r.text.includes("500.00"));

// 9ب) طلب جديد + إلغاء من المستخدم
r = await req("/billing/topup", { method: "POST", cookie: userCookie, body: new URLSearchParams({ package: "egp-100" }) });
ok("طلب تاني اتقبل بعد ما الأول اتقرر", r.location.includes("ok="), r.location);
r = await req("/billing", { cookie: userCookie });
const cancelId = (r.text.match(/name="id" value="(top_[a-z0-9]+)"/) || [])[1] || "";
ok("الطلب التاني معلق", !!cancelId, cancelId);
r = await req("/billing/topup/cancel", { method: "POST", cookie: userCookie, body: new URLSearchParams({ id: cancelId }) });
ok("إلغاء الطلب 303", r.status === 303 && r.location.includes("ok="), r.location);
r = await req("/billing", { cookie: userCookie });
ok("مفيش طلب معلق بعد الإلغاء", !r.text.includes("طلب شحن قيد المراجعة"));
ok("آخر طلب ظاهر بحالة ملغي", r.text.includes("آخر طلب شحن") && r.text.includes("ملغي"));
ok("الرصيد ما اتغيرش بعد الإلغاء", r.text.includes("250.00"));

// 10) صفحة الدعوات للأدمن (اللي كوده استُخدم مرة)
r = await req("/referrals", { cookie: adminCookie });
ok("GET /referrals 200", r.status === 200, `status=${r.status}`);
ok("فيها كود الدعوة", r.text.includes(inviteCode));
ok("فيها رابط الدعوة", r.text.includes("/signup?code=" + inviteCode));
ok("فيها زرار نسخ", r.text.includes('data-copy="' + inviteCode + '"'));
ok("عدّاد اللي انضموا = 1", /class="value">1</.test(r.text), r.text.slice(0, 300));
ok("مفيش سطر مكافأة مخترع", !r.text.includes("مكافأة") && !r.text.includes("مكافأه"));
ok("آخر انضمام ظاهر بتاريخ", r.text.includes("آخر واحد انضم") && !r.text.includes("لسه محدش سجّل بكودك"));

// 11) الدعوات للمستخدم (كوده هو، محدش استخدمه)
r = await req("/referrals", { cookie: userCookie });
ok("صفحة الدعوات للمستخدم 200", r.status === 200);
ok("عدّاد المستخدم = 0", /class="value">0</.test(r.text));
ok("مفيش انضمام لسه بيبان", r.text.includes("لسه محدش سجّل بكودك"));

// 12) صفحات قديمة لسه شغالة
for (const p of ["/dashboard", "/keys", "/usage", "/account", "/docs", "/admin"]) {
  const cookie = p === "/admin" ? adminCookie : userCookie;
  const res = await req(p, { cookie });
  ok(`GET ${p} 200`, res.status === 200, `status=${res.status}`);
}
r = await req("/", {});
ok("GET / 200", r.status === 200);

// 13) الـ API لسه شغال مع الرصيد الجديد
r = await req("/keys/create", { method: "POST", cookie: userCookie, body: new URLSearchParams({ label: "billing-test" }) });
const apiKey = (r.text.match(/sk-suly-[A-Za-z0-9]{20,}/) || [])[0] || "";
ok("مفتاح API اتولد", !!apiKey, apiKey.slice(0, 12));

r = await req("/v1/me", { bearer: apiKey });
ok("GET /v1/me 200", r.status === 200, `status=${r.status} ${r.text.slice(0, 120)}`);
const me = r.status === 200 ? JSON.parse(r.text) : {};
ok("الرصيد في /v1/me أكبر من صفر", (me.balance_usd || 0) > 0, String(me.balance_usd));

r = await req("/v1/chat/completions", {
  method: "POST",
  bearer: apiKey,
  body: { model: "suly-onyx", messages: [{ role: "user", content: "مرحبا" }] },
});
ok("طلب شات 200", r.status === 200, `status=${r.status} ${r.text.slice(0, 160)}`);
const chat = r.status === 200 ? JSON.parse(r.text) : {};
ok("الرد بشكل OpenAI", chat.object === "chat.completion" && Array.isArray(chat.choices));
ok("الرصيد قل بعد الطلب", (chat.usage?.balance_remaining_usd ?? 999) < (me.balance_usd || 0));

r = await req("/v1/models", { bearer: apiKey });
ok("GET /v1/models 200", r.status === 200);

// 14) الطلب اللي اتخصم منه ظاهر في صفحة الرصيد بالجنيه
r = await req("/billing", { cookie: userCookie });
ok("العمليات لسه بالجنيه", !r.text.includes("$"));

console.log(results.join("\n"));
console.log(`\n${pass} ناجح، ${fail} فاشل`);
process.exit(fail ? 1 : 0);
