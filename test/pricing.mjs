// اختبار حي للسيرفر المحلي (wrangler dev --local) مع مزوّد وهمي:
// أسعار البيع لكل نموذج عند المزوّد، الخصم بسعر الهدف اللي رد فعلًا، السقف، وفحص الميزانية.
const BASE = process.env.BASE || "http://127.0.0.1:8787";
const ADMIN = process.env.ADMIN_COOKIE || "";
const UA = process.env.USER_A_COOKIE || "";
const UB = process.env.USER_B_COOKIE || "";
const AB = process.env.ADMIN_BASE || "/admin";
const A = (p) => AB + p.slice("/admin".length);

let pass = 0;
let fail = 0;
const results = [];
function ok(name, cond, extra = "") {
  if (cond) {
    pass += 1;
    results.push("PASS  " + name);
  } else {
    fail += 1;
    results.push("FAIL  " + name + (extra ? " — " + extra : ""));
  }
}

async function req(path, { method = "GET", cookie = null, body = null, bearer = null, headers = {}, redirect = "manual" } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  if (bearer) h.authorization = `Bearer ${bearer}`;
  let payload;
  if (body instanceof URLSearchParams) {
    h["content-type"] = "application/x-www-form-urlencoded";
    payload = body.toString();
  } else if (body !== null && body !== undefined) {
    h["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers: h, body: payload, redirect });
  const text = await res.text();
  return { res, status: res.status, text, location: res.headers.get("location") || "" };
}

function costOf(json) {
  const u = json && json.usage ? json.usage : json;
  return u && u.cost_egp !== undefined ? Number(u.cost_egp) : NaN;
}

async function adminSetPrice(model, inPrice, outPrice) {
  return req(`${AB}/models/${encodeURIComponent(model)}/targets/${encodeURIComponent(model)}/price`);
}

// ---------- ١) الخدمة والصفحات العامة ----------
let r = await req("/healthz");
ok("GET /healthz", r.status === 200, `status ${r.status}`);
for (const p of ["/", "/docs", "/login", "/signup", "/models", "/verify", "/forgot"]) {
  r = await req(p);
  ok(`GET ${p}`, r.status === 200 || r.status === 301 || r.status === 302 || r.status === 303, `status ${r.status}`);
}

// ---------- ٢) صفحات الأدمن ----------
for (const p of [A("/admin"), A("/admin/models"), A("/admin/providers"), A("/admin/users"), A("/admin/topups"), A("/admin/usage"), A("/admin/codes"), A("/admin/settings")]) {
  r = await req(p, { cookie: ADMIN });
  ok(`GET ${p} (admin)`, r.status === 200, `status ${r.status}`);
}

// ---------- ٣) مزوّد وهمي + مفتاح ----------
r = await req(A("/admin/providers"), {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({
    name: "FakeProv",
    base_url: "http://127.0.0.1:8799/v1",
    key: "sk-fake-test-key-123",
    key_label: "test",
  }),
});
ok("POST /admin/providers", r.status === 303 || r.status === 302, `status ${r.status} ${r.text.slice(0, 200)}`);

// ---------- ٤) سعر الموديل المنشور (السقف) ----------
r = await req(A("/admin/models/suly-apex-5/price"), {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({ price_in_egp: "900", price_out_egp: "4500" }),
});
ok("POST /admin/models/suly-apex-5/price", r.status === 303 || r.status === 302, `status ${r.status}`);

// ---------- ٥) قراءة معرّف المفتاح وإضافة الهدف ----------
r = await req(A("/admin/models"), { cookie: ADMIN });
const keyMatch = r.text.match(/value="(pkey_[A-Za-z0-9]+)"/);
ok("admin page shows provider key", Boolean(keyMatch), "no pkey_ id in page");
const keyId = keyMatch ? keyMatch[1] : "";

r = await req(A("/admin/models/suly-apex-5/targets/add"), {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({ key_id: keyId, upstream: "fake-free-model" }),
});
ok("POST targets/add", r.status === 303 || r.status === 302, `status ${r.status} ${r.text.slice(0, 200)}`);

// ---------- ٦) الهدف الجديد اتولد بسعر الموديل (مفيش تغيير في الفاتورة) ----------
r = await req(A("/admin/models"), { cookie: ADMIN });
const targetMatch = r.text.match(new RegExp(AB + "\\/models\\/suly-apex-5\\/targets\\/(tgt_[A-Za-z0-9]+)\\/price"));
ok("admin page shows the target price form", Boolean(targetMatch), "no tgt_ price form");
const targetId = targetMatch ? targetMatch[1] : "";
const seededIn = r.text.match(/name="sell_in_egp" value="([^"]*)"/);
const seededOut = r.text.match(/name="sell_out_egp" value="([^"]*)"/);
ok("target seeded with model input price 900", seededIn && Number(seededIn[1]) === 900, seededIn ? seededIn[1] : "none");
ok("target seeded with model output price 4500", seededOut && Number(seededOut[1]) === 4500, seededOut ? seededOut[1] : "none");

// ---------- ٧) مفتاح API للمستخدمين ----------
async function makeKey(cookie, label) {
  const res = await req("/keys/create", {
    method: "POST",
    cookie,
    headers: { "x-keys-dialog": "1" },
    body: new URLSearchParams({ label }),
  });
  let json = {};
  try {
    json = JSON.parse(res.text);
  } catch {}
  return { status: res.status, key: json.key || "" };
}
const keyA = await makeKey(UA, "test-a");
const keyB = await makeKey(UB, "test-b");
ok("POST /keys/create (user A)", keyA.status === 200 && keyA.key.startsWith("sk-"), `${keyA.status} ${keyA.key.slice(0, 6)}`);
ok("POST /keys/create (user B)", keyB.status === 200 && keyB.key.startsWith("sk-"), `${keyB.status}`);

// ---------- ٨) صفحات المستخدم ----------
for (const p of ["/dashboard", "/keys", "/usage", "/billing", "/account", "/playground"]) {
  r = await req(p, { cookie: UB });
  ok(`GET ${p} (user)`, r.status === 200, `status ${r.status}`);
}

const chatBody = { model: "suly-apex-5", messages: [{ role: "user", content: "قول OK" }], max_tokens: 100 };
async function chat(key, extra = {}) {
  const res = await req("/v1/chat/completions", { method: "POST", bearer: key, body: { ...chatBody, ...extra } });
  let json = {};
  try {
    json = JSON.parse(res.text);
  } catch {}
  return { status: res.status, json, text: res.text };
}

// ---------- ٩) فحص الميزانية بسعر الهدف: رصيد صغير جدًا ----------
// رصيد المستخدم A = 0.02 ج.م. بسعر الموديل (900/4500) الطلب مستحيل، وبسعر الهدف (5/10) يعدي.
let c = await chat(keyA.key);
ok("budget check uses model price first: 402 with tiny balance", c.status === 402, `status ${c.status} ${c.text.slice(0, 160)}`);

r = await req(`${AB}/models/suly-apex-5/targets/${targetId}/price`, {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({ sell_in_egp: "5", sell_out_egp: "10" }),
});
ok("POST target price 5/10", r.status === 303 || r.status === 302, `status ${r.status}`);

c = await chat(keyA.key);
ok("same request now passes on the target price (200)", c.status === 200, `status ${c.status} ${c.text.slice(0, 160)}`);
ok("charged at the target price (0.01 EGP for 1000/500 tokens)", Math.abs(costOf(c.json) - 0.01) < 1e-9, `cost_egp ${costOf(c.json)}`);

// ---------- ١٠) الخصم بسعر الهدف لمستخدم برصيد كافي ----------
c = await chat(keyB.key);
ok("user B request 200", c.status === 200, `status ${c.status} ${c.text.slice(0, 160)}`);
ok("user B charged at target price 0.01", Math.abs(costOf(c.json) - 0.01) < 1e-9, `cost_egp ${costOf(c.json)}`);

// ---------- ١١) السقف: سعر الهدف أعلى من سعر الموديل ----------
r = await req(`${AB}/models/suly-apex-5/targets/${targetId}/price`, {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({ sell_in_egp: "5000", sell_out_egp: "9000" }),
});
ok("POST target price above the model price", r.status === 303 || r.status === 302, `status ${r.status}`);
r = await req(A("/admin/models"), { cookie: ADMIN });
ok("admin page flags the cap", r.text.includes("محدود بسعر الموديل"), "no cap badge");
c = await chat(keyB.key);
ok("charge capped at the model price (3.15 EGP)", Math.abs(costOf(c.json) - 3.15) < 1e-9, `cost_egp ${costOf(c.json)}`);

// ---------- ١٢) مسح السعر = يرجع لسعر الموديل ----------
r = await req(`${AB}/models/suly-apex-5/targets/${targetId}/price`, {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({ sell_in_egp: "", sell_out_egp: "" }),
});
ok("POST clear target price", r.status === 303 || r.status === 302, `status ${r.status}`);
c = await chat(keyB.key);
ok("cleared price falls back to the model price (3.15)", Math.abs(costOf(c.json) - 3.15) < 1e-9, `cost_egp ${costOf(c.json)}`);

// ---------- ١٣) الستريمينج بنفس السعر ----------
r = await req(`${AB}/models/suly-apex-5/targets/${targetId}/price`, {
  method: "POST",
  cookie: ADMIN,
  body: new URLSearchParams({ sell_in_egp: "5", sell_out_egp: "10" }),
});
const streamRes = await req("/v1/chat/completions", {
  method: "POST",
  bearer: keyB.key,
  body: { ...chatBody, stream: true },
});
ok("streaming request 200", streamRes.status === 200, `status ${streamRes.status}`);
ok("streaming body has chunks", streamRes.text.includes("data:") && streamRes.text.includes("[DONE]"), streamRes.text.slice(0, 120));

// ---------- ١٤) الـ playground بيمشي على نفس السعر ----------
const pg = await req("/playground/chat", {
  method: "POST",
  cookie: UB,
  body: { model: "suly-apex-5", messages: [{ role: "user", content: "قول OK" }] },
});
let pgJson = {};
try {
  pgJson = JSON.parse(pg.text);
} catch {}
ok("POST /playground/chat 200", pg.status === 200, `status ${pg.status} ${pg.text.slice(0, 160)}`);
ok("playground reports a cost", Boolean(pgJson.playground && pgJson.playground.cost_egp), JSON.stringify(pgJson.playground || {}));

// ---------- ١٥) الشحن: تقديم طلب وإلغاءه ----------
r = await req("/billing/topup", {
  method: "POST",
  cookie: UB,
  body: new URLSearchParams({ amount_egp: "50", method: "wallet" }),
});
ok("POST /billing/topup", r.status === 303 || r.status === 302, `status ${r.status} ${r.text.slice(0, 160)}`);
const topupId = (r.location.match(/\/billing\/topup\/([^/?]+)/) || [])[1] || "";
ok("topup submit redirects cleanly (no 5xx)", r.status < 500, r.location);
if (topupId) {
  r = await req("/billing/topup/cancel", { method: "POST", cookie: UB, body: new URLSearchParams({ id: topupId }) });
  ok("POST /billing/topup/cancel", r.status === 303 || r.status === 302, `status ${r.status}`);
}

// ---------- ١٦) التسجيل والتحقق وتسجيل الدخول ----------
const email = `pricing${Date.now()}@suly.test`;
r = await req("/signup", {
  method: "POST",
  body: new URLSearchParams({ email, password: "TestPass12345", name: "Pricing Test", terms: "on" }),
});
ok("POST /signup", r.status < 500, `status ${r.status} ${r.text.slice(0, 160)}`);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email, password: "TestPass12345" }) });
ok("POST /login", r.status < 500, `status ${r.status}`);
const loginCookie = (r.res.headers.get("set-cookie") || "").match(/suly_session=[^;]+/);
ok("login answers sanely (401 or 303 with a session)", r.status === 401 || (r.status >= 300 && r.status < 400 && Boolean(loginCookie)), `status ${r.status}`);
console.log(results.join("\n"));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
