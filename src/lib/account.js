// الحسابات: فترة السماح قبل الحذف النهائي، والتقييد، والمسح النهائي اللي بيشغّله الكرون.
import { all, one, run, newId, nowIso } from "./db.js";

const DEFAULT_GRACE_DAYS = 30;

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
export async function purgeUser(env, id, { actorId = "cron" } = {}) {
  const user = await one(env, "SELECT id, email, balance_micros FROM users WHERE id = ?", [id]);
  if (!user) return false;
  const statements = [
    "DELETE FROM topup_proofs WHERE topup_id IN (SELECT id FROM topup_requests WHERE user_id = ?)",
    "DELETE FROM topup_requests WHERE user_id = ?",
    "DELETE FROM requests WHERE user_id = ?",
    "DELETE FROM api_keys WHERE user_id = ?",
    "DELETE FROM notifications WHERE user_id = ?",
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
      "purge",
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
