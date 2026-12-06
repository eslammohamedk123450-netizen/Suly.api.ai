// اختبار شامل ضد السيرفر المحلي (wrangler dev --local)
const BASE = process.env.BASE || "http://127.0.0.1:8787";
let pass = 0, fail = 0;
const results = [];

function ok(name, cond, extra = "") {
  if (cond) { pass++; results.push(`PASS  ${name}`); }
  else { fail++; results.push(`FAIL  ${name}${extra ? " — " + extra : ""}`); }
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
  if (body instanceof URLSearchParams) { headers["content-type"] = "application/x-www-form-urlencoded"; payload = body.toString(); }
  else if (body) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers, body: payload, redirect });
  const text = await res.text();
  return { res, text, status: res.status, location: res.headers.get("location") || "", cookie: getCookie(res) };
}

const email = `test${Date.now()}@suly.test`;
const password = "TestPass12345";

// 1) الصفحة الرئيسية
let r = await req("/");
ok("GET / 200", r.status === 200);
ok("/ فيها اسم البوابة", r.text.includes("Suly.Api.Ai"));
ok("/ فيها رابط التسجيل", r.text.includes('href="/signup"'));

// 2) التوثيق
r = await req("/docs");
ok("GET /docs 200", r.status === 200);
ok("/docs فيها الأمثلة", r.text.includes("/v1/chat/completions") && r.text.includes("curl"));

// 3) الإعداد الأول
r = await req("/setup");
ok("GET /setup 200 قبل أي حساب", r.status === 200);
r = await req("/setup", { method: "POST", body: new URLSearchParams({ email, password, name: "Admin Test" }) });
ok("POST /setup 303", r.status === 303, `status=${r.status} ${r.text.slice(0, 200)}`);
const adminCookie = r.cookie;
ok("كوكي جلسة الأدمن", !!adminCookie);

// 4) /setup اتقفل بعد كده
r = await req("/setup");
ok("GET /setup 403 بعد الإنشاء", r.status === 403);

// 5) لوحة الأدمن
r = await req("/admin", { cookie: adminCookie });
ok("GET /admin 200", r.status === 200);
ok("/admin فيها الأدمن نفسه", r.text.includes(email));

// 6) كود دعوة
r = await req("/admin/invites", { method: "POST", cookie: adminCookie, body: new URLSearchParams({ note: "test", max_uses: "2" }) });
ok("POST /admin/invites 303", r.status === 303);
const invite = decodeURIComponent((r.location.match(/invite=([^&]+)/) || [])[1] || "");
ok("كود الدعوة اتولد", /^[A-Z0-9]{8}$/.test(invite), invite);

// 7) التسجيل
const userEmail = `u${Date.now()}@suly.test`;
r = await req("/signup", { method: "POST", body: new URLSearchParams({ email: userEmail, password, name: "User Test", invite }) });
ok("POST /signup 303", r.status === 303, r.text.slice(0, 200));
const userCookie = r.cookie;
ok("كوكي جلسة المستخدم", !!userCookie);

// 8) كود الدعوة استُخدم
r = await req("/signup", { method: "POST", body: new URLSearchParams({ email: `x${Date.now()}@suly.test`, password, invite }) });
ok("نفس الكود يشتغل تاني (max_uses=2)", r.status === 303);
r = await req("/signup", { method: "POST", body: new URLSearchParams({ email: `y${Date.now()}@suly.test`, password, invite }) });
ok("الكود يقف بعد الاستخدامات", r.status === 400);

// 9) تسجيل بكود غلط
r = await req("/signup", { method: "POST", body: new URLSearchParams({ email: `z${Date.now()}@suly.test`, password, invite: "WRONGCOD" }) });
ok("كود غلط مرفوض", r.status === 400);

// 10) لوحة المستخدم بدون مفتاح
r = await req("/dashboard", { cookie: userCookie });
ok("GET /dashboard 200", r.status === 200);
ok("مفيش مفتاح لسه", r.text.includes("توليد مفتاح") && r.text.includes("مفيش مفتاح على حسابك"));

// 11) توليد مفتاح
r = await req("/dashboard/key", { method: "POST", cookie: userCookie });
ok("POST /dashboard/key 200", r.status === 200);
const keyMatch = r.text.match(/sk-suly-[A-Za-z0-9]{20,}/);
const apiKey = keyMatch ? keyMatch[0] : "";
ok("المفتاح ظهر مرة واحدة", !!apiKey, apiKey.slice(0, 12));
r = await req("/dashboard", { cookie: userCookie });
ok("بعد التحديث المفتاح مخفي", !r.text.includes(apiKey) && r.text.includes("••••"));

// 12) رصيد صفر → 402
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "مرحبا" }] } });
ok("رصيد صفر يرجّع 402", r.status === 402, `status=${r.status} ${r.text.slice(0, 160)}`);
ok("402 فيها كود insufficient_balance", r.text.includes("insufficient_balance"));

// 13) مفتاح غلط → 401
r = await req("/v1/chat/completions", { method: "POST", bearer: "sk-suly-wrongwrongwrongwrong", body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("مفتاح غلط 401", r.status === 401);

// 14) موديل غلط → 404
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "gpt-4", messages: [{ role: "user", content: "hi" }] } });
ok("موديل غير متاح 404", r.status === 404);

// 15) إضافة رصيد من الأدمن
r = await req("/admin", { cookie: adminCookie });
const row = r.text.split("<tr>").find((t) => t.includes(userEmail)) || "";
const userId = (row.match(/usr_[a-z0-9]+/) || [])[0];
ok("لقينا id المستخدم في لوحة الأدمن", !!userId, userId);
r = await req(`/admin/users/${userId}/balance`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ amount: "5" }) });
ok("إضافة رصيد 303", r.status === 303, r.text.slice(0, 120));

// 16) طلب ناجح
const before = await req("/v1/me", { bearer: apiKey });
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "اكتب جملة ترحيب" }] } });
ok("طلب ناجح 200", r.status === 200, `status=${r.status} ${r.text.slice(0, 200)}`);
let data = {};
try { data = JSON.parse(r.text); } catch {}
ok("الرد بشكل OpenAI", data.object === "chat.completion" && Array.isArray(data.choices));
ok("اسم الموديل عندنا في الرد", data.model === "suly-onyx");
ok("usage موجود", data.usage && data.usage.prompt_tokens > 0);
ok("التكلفة اتخصمت", data.usage.balance_remaining_usd < 5);
const after = await req("/v1/me", { bearer: apiKey });
ok("الرصيد قل في /v1/me", JSON.parse(after.text).balance_usd < JSON.parse(before.text).balance_usd);

// 17) الموديلات
r = await req("/v1/models", { bearer: apiKey });
ok("GET /v1/models 200", r.status === 200);
const modelsList = JSON.parse(r.text).data.map((m) => m.id);
ok("أسماء الموديلات بتاعتنا", modelsList.includes("suly-onyx") && modelsList.includes("suly-apex"), modelsList.join(","));
ok("مفيش أسماء المزوّد", !modelsList.some((n) => /gemini|gpt|claude/i.test(n)));

// 18) صفحة الاستخدام فيها الطلب
r = await req("/usage", { cookie: userCookie });
ok("GET /usage 200", r.status === 200);
ok("/usage فيها الطلب", r.text.includes("suly-onyx") && r.text.includes("$"));

// 19) الحد اليومي
r = await req(`/admin/users/${userId}/cap`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ cap: "0.000001" }) });
ok("تحديد حد يومي 303", r.status === 303);
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("تجاوز الحد اليومي 429", r.status === 429, `status=${r.status} ${r.text.slice(0, 160)}`);

// 20) إلغاء الحد + رصيد صغير جدًا → يقف عند الصفر
await req(`/admin/users/${userId}/cap`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ cap: "0" }) });
const meNow = JSON.parse((await req("/v1/me", { bearer: apiKey })).text);
const drain = -(meNow.balance_usd - 0.000001);
r = await req(`/admin/users/${userId}/balance`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ amount: drain.toFixed(6) }) });
ok("خصم رصيد 303", r.status === 303);
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
const bal = r.status === 200 ? JSON.parse(r.text).usage.balance_remaining_usd : null;
ok("طلب أخير بيستنزف الرصيد", r.status === 200 && bal === 0, `status=${r.status} bal=${bal}`);
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("بعد الصفر الطلب بيترفض 402", r.status === 402);

// 21) إيقاف المستخدم
r = await req(`/admin/users/${userId}/status`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ status: "disabled" }) });
ok("إيقاف المستخدم 303", r.status === 303);
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("مستخدم موقوف 403", r.status === 403, `status=${r.status}`);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("تسجيل دخول الموقوف مرفوض", r.status === 403);

// 22) تشغيل تاني
await req(`/admin/users/${userId}/status`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ status: "active" }) });

// 23) الصفحات المحمية بدون جلسة
for (const p of ["/dashboard", "/usage", "/admin"]) {
  r = await req(p);
  ok(`${p} بدون جلسة → تحويل للدخول`, r.status === 303 && r.location.startsWith("/login"), `status=${r.status}`);
}

// 24) stream مرفوض بوضوح
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }], stream: true } });
ok("stream مرفوض 400 بوضوح", r.status === 400 && r.text.includes("stream_not_supported"));

// 24b) المفتاح القديم بيقف بعد التوليد الجديد
r = await req("/dashboard/key", { method: "POST", cookie: userCookie });
const newKey = (r.text.match(/sk-suly-[A-Za-z0-9]{20,}/) || [])[0];
ok("مفتاح جديد اتولد", !!newKey && newKey !== apiKey);
r = await req("/v1/chat/completions", { method: "POST", bearer: apiKey, body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("المفتاح القديم بقى 401", r.status === 401, `status=${r.status}`);
r = await req("/v1/models", { bearer: newKey });
ok("المفتاح الجديد شغال", r.status === 200);

// 25) الدخول الصح
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("دخول صح 303", r.status === 303);


// ============ صفحة تجربة النماذج (playground) ============

// 26) الصفحة محمية وبتتعرض بالهوية
r = await req("/playground");
ok("/playground بدون جلسة → تحويل للدخول", r.status === 303 && r.location.startsWith("/login"), `status=${r.status}`);
r = await req("/playground", { cookie: userCookie });
ok("GET /playground 200", r.status === 200, `status=${r.status}`);
ok("/playground فيها العنوان", r.text.includes("تجربة النماذج"));
ok("/playground فيها الرصيد بالجنيه", r.text.includes("الرصيد الحالي") && r.text.includes("ج.م"));
ok("/playground فيها اختيار الموديل", r.text.includes('id="pg-model"') && r.text.includes("suly-onyx") && r.text.includes("suly-apex"));
ok("/playground فيها خانة الرسالة وزر الإرسال", r.text.includes('id="pg-input"') && r.text.includes('id="pg-send"'));
ok("/playground مفيش دولار في الصفحة", !r.text.includes("$"));
ok("/playground فيها رابط الشات", r.text.includes('href="/playground"') && r.text.includes("تجربة النماذج"));

// 27) الشات محتاج جلسة
r = await req("/playground/chat", { method: "POST", body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("/playground/chat بدون جلسة 401", r.status === 401, `status=${r.status}`);

// 28) رصيد صفر → 402 برسالة واضحة
r = await req("/playground/chat", { cookie: userCookie, method: "POST", body: { model: "suly-onyx", messages: [{ role: "user", content: "مرحبا" }] } });
ok("playground: رصيد صفر 402", r.status === 402, `status=${r.status} ${r.text.slice(0, 160)}`);
ok("playground: رسالة الرصيد", r.text.includes("الرصيد خلص") && r.text.includes("insufficient_balance"));

// 29) طلب ناجح بعد إضافة رصيد
await req(`/admin/users/${userId}/balance`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ amount: "5" }) });
r = await req("/playground/chat", { cookie: userCookie, method: "POST", body: { model: "suly-onyx", messages: [{ role: "user", content: "اكتب جملة ترحيب" }] } });
ok("playground: طلب ناجح 200", r.status === 200, `status=${r.status} ${r.text.slice(0, 200)}`);
let pgData = {};
try { pgData = JSON.parse(r.text); } catch {}
ok("playground: الرد فيه نص", pgData?.choices?.[0]?.message?.content?.length > 0);
ok("playground: توكنز في الرد", pgData?.usage?.prompt_tokens > 0 && pgData?.usage?.completion_tokens > 0);
ok("playground: تكلفة بالجنيه", typeof pgData?.playground?.cost_egp === "string" && pgData.playground.cost_egp.includes("ج.م"), pgData?.playground?.cost_egp);
ok("playground: الرصيد المتبقي بالجنيه", typeof pgData?.playground?.balance_egp === "string" && pgData.playground.balance_egp.includes("ج.م"));
ok("playground: الموديل مسعّر", pgData?.playground?.unpriced === false);
ok("playground: التكلفة اتخصمت", pgData?.usage?.balance_remaining_usd < 5);

// 30) محادثة متعددة الردود
const thread = [
  { role: "user", content: "الرسالة الأولى" },
  { role: "assistant", content: "رد أول" },
  { role: "user", content: "الرسالة التانية" },
];
r = await req("/playground/chat", { cookie: userCookie, method: "POST", body: { model: "suly-apex", messages: thread } });
ok("playground: محادثة متعددة 200", r.status === 200, `status=${r.status}`);
ok("playground: موديل تاني اتستخدم", JSON.parse(r.text).model === "suly-apex");

// 31) مدخلات غلط
r = await req("/playground/chat", { cookie: userCookie, method: "POST", body: { model: "suly-onyx", messages: [] } });
ok("playground: رسائل فاضية 400", r.status === 400 && r.text.includes("invalid_messages"), `status=${r.status}`);
r = await req("/playground/chat", { cookie: userCookie, method: "POST", body: { model: "gpt-4", messages: [{ role: "user", content: "hi" }] } });
ok("playground: موديل غير متاح 404", r.status === 404 && r.text.includes("model_not_found"), `status=${r.status}`);
r = await req("/playground/chat", { cookie: userCookie, method: "POST", body: { model: "suly-onyx", messages: Array.from({ length: 41 }, () => ({ role: "user", content: "x" })) } });
ok("playground: محادثة طويلة 400", r.status === 400 && r.text.includes("conversation_too_long"), `status=${r.status}`);

// 32) مستخدم جديد من غير مفتاح
r = await req("/admin/invites", { method: "POST", cookie: adminCookie, body: new URLSearchParams({ note: "playground", max_uses: "1" }) });
const invite2 = decodeURIComponent((r.location.match(/invite=([^&]+)/) || [])[1] || "");
r = await req("/signup", { method: "POST", body: new URLSearchParams({ email: `nokey${Date.now()}@suly.test`, password, name: "No Key", invite: invite2 }) });
const noKeyCookie = r.cookie;
r = await req("/playground", { cookie: noKeyCookie });
ok("playground: تنبيه مفيش مفتاح", r.status === 200 && r.text.includes("محتاج مفتاح API عشان تجرب من هنا"), `status=${r.status}`);
r = await req("/playground/chat", { cookie: noKeyCookie, method: "POST", body: { model: "suly-onyx", messages: [{ role: "user", content: "hi" }] } });
ok("playground: طلب من غير مفتاح 409", r.status === 409 && r.text.includes("no_api_key"), `status=${r.status}`);

// 33) الشات سجّل في الاستخدام (مش محادثة، استهلاك فقط)
r = await req("/usage", { cookie: userCookie });
ok("playground: الاستهلاك بيتسجل", r.text.includes("suly-apex"));

console.log(results.join("\n"));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
