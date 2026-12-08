// اختبار تنظيف الحسابات غير الموثّقة: استثناء المسجّلين قبل اليوم، والحذف بعد ما القاعدة تفتح.
// PHASE=default: الحسابات القديمة المسجّلة قبل اليوم مستثناة → صفر حذف.
// PHASE=open: نفس الحسابات بعد ما الاستثناء يتحرك لتاريخ قديم → الحساب القديم بيتمسح والباقي بيفضل.
const BASE = process.env.ADMIN_BASE || "/ctrl-test-local-2026";
const COOKIE = process.env.ADMIN_COOKIE || "";
const HOST = "http://127.0.0.1:8787";
const PHASE = process.env.PHASE || "default";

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

async function page(path = "/users") {
  const res = await fetch(HOST + BASE + path, { headers: { cookie: COOKIE } });
  return { status: res.status, html: await res.text() };
}

const emails = {
  prelaunch: "prelaunch-unverified@suly.test",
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

const after = await page();
check("صفحة المستخدمين بتفتح بعد التنظيف", after.status === 200, "status " + after.status);
const deletedTab = await page("/users?tab=deleted");
const gone = (mail) => !after.html.includes(mail) && !deletedTab.html.includes(mail);

if (PHASE === "default") {
  check("الاستثناء على ٩ ديسمبر", out.exempt_before === "2026-12-08T22:00:00.000Z", JSON.stringify(out));
  check("مفيش أي حذف قبل ما القاعدة تفتح", out.deleted === 0, JSON.stringify(out));
  check("مفيش تذكير لحساب مستثنى", out.candidates === 0, JSON.stringify(out));
  for (const [k, mail] of Object.entries(emails)) {
    check(`الحساب المستثنى فضل زي ما هو: ${k}`, !gone(mail));
  }
} else {
  check("الحساب القديم المسجّل قبل اليوم اتمسح بعد فتح القاعدة", gone(emails.prelaunch));
  check("اتمسح حساب واحد بس", out.deleted === 1, JSON.stringify(out));
  check("مرشح تذكير واحد بس", out.candidates === 1, JSON.stringify(out));
  check("مفيش إيميل ميلر محليًا فالتذكير فشل", out.reminders_failed === 1 && out.reminders_sent === 0, JSON.stringify(out));
  check("الحساب الجديد فضل", !gone(emails.fresh));
  check("اللي عليه رصيد فضل", !gone(emails.rich));
  check("حساب الأدمن فضل", !gone(emails.boss));
  check("اللي عنده طلبات فضل", !gone(emails.used));
  check("حساب التذكير فضل (لسه ما استحقش الحذف)", !gone(emails.remind));
}

console.log(`\n[${PHASE}] ${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
