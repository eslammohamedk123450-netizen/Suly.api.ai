// اختبار تنظيف الحسابات غير الموثّقة: القديم بيتمسح، الجديد واللي عليه رصيد والأدمن واللي طلب بيفضلوا.
const BASE = process.env.ADMIN_BASE || "/ctrl-test-local-2026";
const COOKIE = process.env.ADMIN_COOKIE || "";
const HOST = "http://127.0.0.1:8787";

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass++;
    console.log(`  PASS ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${extra ? " :: " + extra : ""}`);
  }
}

async function page() {
  const res = await fetch(HOST + BASE + "/users", { headers: { cookie: COOKIE } });
  const html = await res.text();
  return { status: res.status, html };
}

const emails = {
  old: "old-unverified@suly.test",
  fresh: "fresh-unverified@suly.test",
  rich: "rich-unverified@suly.test",
  boss: "boss-unverified@suly.test",
  used: "used-unverified@suly.test",
  remind: "remind-unverified@suly.test",
};

const before = await page();
check("صفحة المستخدمين بتفتح", before.status === 200, "status " + before.status);
for (const [k, mail] of Object.entries(emails)) {
  check(`الحساب موجود قبل التنظيف: ${k}`, before.html.includes(mail));
}

const res = await fetch(HOST + BASE + "/maintenance/unverified?format=json", { method: "POST", headers: { cookie: COOKIE } });
const text = await res.text();
check("endpoint التنظيف بيرد 200", res.status === 200, "status " + res.status + " " + text.slice(0, 200));
let out = {};
try {
  out = JSON.parse(text);
} catch {
  check("رد التنظيف JSON", false, text.slice(0, 200));
}

check("المدة ٧ أيام", out.after_days === 7, JSON.stringify(out));
check("التذكير قبل الحذف بيوم", out.remind_before_days === 1, JSON.stringify(out));
check("اتمسح حساب واحد بس", out.deleted === 1, JSON.stringify(out));
check("مرشح تذكير واحد بس", out.candidates === 1, JSON.stringify(out));
check("مفيش إيميل ميلر محليًا فالتذكير فشل", out.reminders_failed === 1 && out.reminders_sent === 0, JSON.stringify(out));

const after = await page();
check("صفحة المستخدمين بتفتح بعد التنظيف", after.status === 200, "status " + after.status);
check("الحساب القديم غير الموثّق اتمسح", !after.html.includes(emails.old));
check("الحساب الجديد فضل", after.html.includes(emails.fresh));
check("اللي عليه رصيد فضل", after.html.includes(emails.rich));
check("حساب الأدمن فضل", after.html.includes(emails.boss));
check("اللي عنده طلبات فضل", after.html.includes(emails.used));
check("حساب التذكير فضل (لسه ما استحقش الحذف)", after.html.includes(emails.remind));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
