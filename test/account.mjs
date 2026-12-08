// اختبار التقييد والحذف المؤجل على السيرفر المحلي.
const BASE = process.env.BASE || "http://127.0.0.1:8787";
let pass = 0, fail = 0; const results = [];
function ok(name, cond, extra = "") { if (cond) { pass++; results.push(`PASS  ${name}`); } else { fail++; results.push(`FAIL  ${name}${extra ? " — " + extra : ""}`); } }
function getCookie(res) { const sc = res.headers.get("set-cookie") || ""; const m = sc.match(/suly_session=([^;]+)/); return m ? `suly_session=${m[1]}` : null; }
async function req(path, { method = "GET", cookie = null, body = null, redirect = "manual" } = {}) {
  const headers = {}; if (cookie) headers.cookie = cookie; headers["cf-connecting-ip"] = "10." + (ipSeq++ % 250) + ".0." + (1 + (ipSeq % 200)); let payload;
  if (body) { headers["content-type"] = "application/x-www-form-urlencoded"; payload = body.toString(); }
  const AB = process.env.ADMIN_BASE || "";
  const full = path.startsWith("/admin") ? BASE + AB + path.slice(6) : BASE + path;
  const res = await fetch(full, { method, headers, body: payload, redirect });
  const text = await res.text();
  return { status: res.status, text, location: res.headers.get("location") || "", cookie: getCookie(res) };
}
let ipSeq = 1;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stamp = Date.now();
const adminEmail = `admin${stamp}@suly.test`, userEmail = `user${stamp}@suly.test`, password = "TestPass12345";

let adminCookie = process.env.ADMIN_COOKIE || null;
if (adminCookie) {
  ok("كوكي أدمن جاهز", true);
} else {
  const s0 = await req("/setup", { method: "POST", body: new URLSearchParams({ email: adminEmail, password, name: "Admin" }) });
  ok("إنشاء أدمن", s0.status === 303, `status=${s0.status}`);
  adminCookie = s0.cookie;
}

let r = await req("/signup", { method: "POST", body: new URLSearchParams({ email: userEmail, password, name: "User One" }) });
ok("تسجيل مستخدم", r.status === 303, `status=${r.status}`);
const userCookie = r.cookie;

r = await req("/admin/users", { cookie: adminCookie });
let userId = "";
{
  const re = /\/users\/(usr_[A-Za-z0-9_]+)/g;
  let mm;
  while ((mm = re.exec(r.text))) {
    const seg = r.text.slice(mm.index, mm.index + 400);
    if (seg.includes(userEmail)) { userId = mm[1]; break; }
  }
}
ok("معرفة id المستخدم من لستة الأدمن", !!userId, `status=${r.status} hasEmail=${r.text.includes(userEmail)}`);

// 1) تقييد
r = await req(`/admin/users/${userId}/restrict`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ reason: "اختبار التقييد" }) });
ok("POST restrict 303", r.status === 303 && /ok=/.test(r.location), `status=${r.status} loc=${r.location}`);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("المستخدم المقيّد ممنوع يدخل", r.status !== 303 && /موقوف|متوقف/.test(r.text), `status=${r.status} loc=${r.location}`);
r = await req("/dashboard", { cookie: userCookie });
ok("جلسة المستخدم المقيّد اتقطعت", r.status !== 200, `status=${r.status}`);

// 2) فك التقييد
r = await req(`/admin/users/${userId}/unrestrict`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({}) });
ok("POST unrestrict 303", r.status === 303 && /ok=/.test(r.location), `status=${r.status} loc=${r.location}`);
r = await req(`/admin/users/${userId}`, { cookie: adminCookie });
const preDeleteHasConfirm = r.text.includes('name="confirm"') && r.text.includes(userEmail);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("بعد فك التقييد الدخول شغال", r.status === 303 && !!r.cookie, `status=${r.status}`);
const userCookie2 = r.cookie;

// 3) حذف بتأكيد غلط
r = await req(`/admin/users/${userId}/delete`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ confirm: "wrong@example.com" }) });
ok("حذف بتأكيد غلط بيترفض", r.status === 303 && /err=/.test(r.location), `loc=${r.location}`);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("بعد التأكيد الغلط الحساب لسه شغال", r.status === 303, `status=${r.status}`);

// 4) حذف مؤجل صح
r = await req(`/admin/users/${userId}/delete`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ confirm: userEmail }) });
ok("حذف مؤجل 303", r.status === 303 && /ok=/.test(r.location), `loc=${r.location}`);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("المحذوف ممنوع يدخل", r.status !== 303, `status=${r.status}`);
r = await req("/dashboard", { cookie: userCookie2 });
ok("جلسة المحذوف اتقطعت", r.status !== 200, `status=${r.status}`);
r = await req(`/admin/users/${userId}`, { cookie: adminCookie });
ok("صفحة المستخدم بتقول محذوف + تاريخ المسح", /محذوف/.test(r.text) && /مسح نهائي|مسح نهائي/.test(r.text));
ok("كارت الحذف فيه تأكيد بالبريد (قبل الحذف)", preDeleteHasConfirm);
r = await req("/admin/log", { cookie: adminCookie }).catch(() => ({ text: "" }));

// 4ب) المحذوف بيتشال من القايمة الأساسية ويظهر في تبويب «المحذوفة»
r = await req("/admin/users", { cookie: adminCookie });
ok("المحذوف مش في القايمة الأساسية", !r.text.includes(userEmail), `status=${r.status}`);
ok("القايمة الأساسية فيها تبويب المحذوفة", r.text.includes("tab=deleted") && r.text.includes("المحذوفة"));
r = await req("/admin/users?tab=deleted", { cookie: adminCookie });
ok("تبويب المحذوفة بيعرض الحساب", r.text.includes(userEmail), `status=${r.status}`);
ok("تبويب المحذوفة فيه تاريخ المسح", /مسح نهائي/.test(r.text));
ok("تبويب المحذوفة فيه زرار استرجاع", r.text.includes(`/users/${userId}/restore`) && /استرجاع الحساب/.test(r.text));
r = await req(`/admin/users/${userId}`, { cookie: adminCookie });
ok("كارت الحذف فيه زرار استرجاع (مش كلام عن زرار فوق)", r.text.includes(`/users/${userId}/restore`) && !/بالزرار اللي فوق/.test(r.text));

// 5) استرجاع
r = await req(`/admin/users/${userId}/restore`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({ back: "deleted" }) });
ok("الاسترجاع من تبويب المحذوفة بيرجع للتبويب", r.status === 303 && /tab=deleted/.test(r.location) && /ok=/.test(r.location), `loc=${r.location}`);
r = await req("/admin/users", { cookie: adminCookie });
ok("بعد الاسترجاع رجع للقايمة الأساسية", r.text.includes(userEmail));
r = await req(`/admin/users/${userId}/restore`, { method: "POST", cookie: adminCookie, body: new URLSearchParams({}) });
ok("POST restore 303", r.status === 303 && /ok=/.test(r.location), `status=${r.status} loc=${r.location}`);
r = await req("/login", { method: "POST", body: new URLSearchParams({ email: userEmail, password }) });
ok("بعد الاسترجاع الدخول شغال", r.status === 303 && !!r.cookie, `status=${r.status}`);

// 6) فترة السماح من الإعدادات
r = await req("/admin/settings/grace-days", { method: "POST", cookie: adminCookie, body: new URLSearchParams({ days: "7" }) });
ok("حفظ فترة السماح 303", r.status === 303 && /ok=/.test(r.location), `loc=${r.location}`);
r = await req("/admin/settings", { cookie: adminCookie });
ok("الإعدادات بتعرض 7", /name="days" value="7"/.test(r.text));

console.log(results.join("\n"));
console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
