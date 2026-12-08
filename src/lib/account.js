// الحسابات: فترة السماح قبل الحذف النهائي، والتقييد، والمسح النهائي اللي بيشغّله الكرون.
import { all, one, run, newId, nowIso } from "./db.js";
import { issueCode } from "./emailcodes.js";
import { sendMail } from "./mailer.js";
import { verifyEmail } from "../ui/emails.js";

const DEFAULT_GRACE_DAYS = 30;

// الحسابات اللي عمرها ما اتأكدت: كل الأرقام اللي تتحكم في التنظيف هنا وبس.
export const UNVERIFIED = {
  deleteAfterDays: 7, // بعد كام يوم من التسجيل بيتمسح لو لسه مش موثّق
  remindBeforeDays: 1, // قبل الحذف بكام يوم يتبعت تذكير (إيميل تأكيد جديد بكود شغّال)
  // الحسابات المسجّلة في أو قبل اليوم ده مستثناة نهائي (سولي طلب يسيب اللي موجودين زي ما هما).
  exemptThrough: "2026-12-08", // بتوقيت القاهرة
};

/** أول لحظة مش مستثناة: أي حساب اتسجل قبلها بيتساب زي ما هو، مفيش تذكير ولا حذف. */
export async function exemptCutoff(env) {
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'unverified_exempt_before'");
    const v = String(row?.value || "").trim();
    if (v && !Number.isNaN(Date.parse(v))) return new Date(Date.parse(v)).toISOString();
  } catch {}
  return new Date(Date.parse(UNVERIFIED.exemptThrough + "T00:00:00+02:00") + 86400000).toISOString();
}

/** فترة السماح بالأيام قبل المسح النهائي (٣٠ افتراضيًا، وقابلة للتغيير من إعدادات الأدمن). */
export async function graceDays(env) {
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'delete_grace_days'");
    const n = Number(String(row?.value ?? "").trim());
    if (Number.isFinite(n) && n >= 1 && n <= 365) return Math.round(n);
  } catch {}
  return DEFAULT_GRACE_DAYS;
}

/** الحسابات المحذوفة اللي خلصت فترة سماحها. */
export async function dueAccounts(env, now = nowIso()) {
  return await all(
    env,
    "SELECT id, email, balance_micros FROM users WHERE status = 'deleted' AND purge_after IS NOT NULL AND purge_after <= ?",
    [now]
  );
}

/** مسح نهائي لحساب واحد: نفس كاسكيد الحذف اللي في صيانة الأدمن، وكل عملية بتتسجل. */
export async function purgeUser(env, id, { actorId = "cron", action = "purge" } = {}) {
  const user = await one(env, "SELECT id, email, balance_micros FROM users WHERE id = ?", [id]);
  if (!user) return false;
  const statements = [
    "DELETE FROM topup_proofs WHERE topup_id IN (SELECT id FROM topup_requests WHERE user_id = ?)",
    "DELETE FROM topup_requests WHERE user_id = ?",
    "DELETE FROM requests WHERE user_id = ?",
    "DELETE FROM api_keys WHERE user_id = ?",
    "DELETE FROM notifications WHERE user_id = ?",
    "DELETE FROM email_codes WHERE user_id = ?",
    "DELETE FROM invite_codes WHERE owner_id = ?",
  ];
  for (const sql of statements) {
    try {
      await run(env, sql, [id]);
    } catch {}
  }
  await run(env, "DELETE FROM users WHERE id = ?", [id]);
  try {
    await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
      newId("log_"),
      actorId,
      action,
      id,
      `${user.email} · رصيد وقت المسح ${(Number(user.balance_micros) / 1e6).toFixed(4)} USD`,
      nowIso(),
    ]);
  } catch {}
  return true;
}

/** بيشغّلها الكرون اليومي: بيمسح اللي خلصت فترته وبيرجّع العدد. */
export async function purgeDueAccounts(env) {
  const rows = await dueAccounts(env);
  let n = 0;
  for (const row of rows) {
    try {
      if (await purgeUser(env, row.id)) n++;
    } catch (err) {
      console.error("purge-user-failed", row.id, err && err.message);
    }
  }
  return n;
}

const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();

/** حسابات عدّت المدة ولسه مش موثّقة، برصيد صفر وبدون أي طلبات، ومش أدمن/مالك. */
export async function unverifiedDue(env) {
  const keep = await exemptCutoff(env);
  return await all(
    env,
    `SELECT u.id, u.email, u.created_at FROM users u
      WHERE u.email_verified_at IS NULL
        AND u.role <> 'admin'
        AND u.status <> 'deleted'
        AND COALESCE(u.balance_micros, 0) = 0
        AND u.created_at <= ?
        AND u.created_at >= ?
        AND NOT EXISTS (SELECT 1 FROM requests r WHERE r.user_id = u.id)
      ORDER BY u.created_at ASC LIMIT 200`,
    [daysAgo(UNVERIFIED.deleteAfterDays), keep]
  );
}

/** اللي المفروض ياخدوا تذكير النهارده: عدّوا (المدة − يوم) ولسه ما اتبعتلهمش تذكير. */
export async function unverifiedToRemind(env) {
  const cutoff = daysAgo(UNVERIFIED.deleteAfterDays - UNVERIFIED.remindBeforeDays);
  const keep = await exemptCutoff(env);
  return await all(
    env,
    `SELECT u.id, u.email, u.name FROM users u
      WHERE u.email_verified_at IS NULL
        AND u.role <> 'admin'
        AND u.status <> 'deleted'
        AND u.verify_reminder_at IS NULL
        AND u.created_at <= ?
        AND u.created_at > ?
        AND u.created_at >= ?
        AND NOT EXISTS (SELECT 1 FROM requests r WHERE r.user_id = u.id)
      ORDER BY u.created_at ASC LIMIT 200`,
    [cutoff, daysAgo(UNVERIFIED.deleteAfterDays), keep]
  );
}

/** تذكير قبل الحذف: إيميل تأكيد جديد بكود شغّال (فرصة تانية لو أول إيميل ما وصلش). */
export async function remindUnverified(env) {
  const rows = await unverifiedToRemind(env);
  let sent = 0,
    failed = 0;
  for (const row of rows) {
    try {
      const issued = await issueCode(env, { user: row, purpose: "verify", ip: "" });
      if (!issued.ok) {
        failed++;
        continue;
      }
      const mail = verifyEmail({ code: issued.code, email: row.email });
      const out = await sendMail(env, { to: row.email, subject: mail.subject, html: mail.html, text: mail.text });
      if (!out.ok) {
        failed++;
        console.log("unverified-remind-not-sent", row.email, out.error || out.mode || "");
        continue;
      }
      const now = nowIso();
      await run(env, "UPDATE users SET verify_reminder_at = ?, updated_at = ? WHERE id = ?", [now, now, row.id]);
      sent++;
    } catch (err) {
      failed++;
      console.error("unverified-remind-failed", row.id, err && err.message);
    }
  }
  return { candidates: rows.length, sent, failed };
}

/** الحذف النهائي للحسابات اللي ما اتأكدتش في المدة، وكل واحد بيتسجل في admin_log. */
export async function purgeUnverified(env) {
  const rows = await unverifiedDue(env);
  let n = 0;
  for (const row of rows) {
    try {
      if (await purgeUser(env, row.id, { actorId: "cron-unverified", action: "purge-unverified" })) n++;
    } catch (err) {
      console.error("purge-unverified-failed", row.id, err && err.message);
    }
  }
  return n;
}
