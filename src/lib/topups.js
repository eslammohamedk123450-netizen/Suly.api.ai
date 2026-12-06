// طلبات شحن الرصيد: إنشاء، إلغاء، وموافقة/رفض من الأدمن.
// كل الحسابات بالميكرو دولار زي باقي النظام، والمبلغ المعروض بالجنيه المصري.
import { all, one, run, newId, nowIso } from "./db.js";
import { findTopupPackage } from "../config.js";
import { egpToMicros } from "./money.js";

function changed(res) {
  return Number(res?.meta?.changes ?? res?.meta?.rows_written ?? 0);
}

/** الطلب المعلق بتاع المستخدم (واحد بالكتير). */
export async function pendingFor(env, userId) {
  return await one(
    env,
    "SELECT * FROM topup_requests WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
    [userId]
  );
}

/** آخر الطلبات اللي اتقررت (موافقة/رفض/إلغاء). */
export async function historyFor(env, userId, limit = 5) {
  return await all(
    env,
    "SELECT * FROM topup_requests WHERE user_id = ? AND status <> 'pending' ORDER BY created_at DESC LIMIT ?",
    [userId, limit]
  );
}

/** إنشاء طلب شحن معلق من باكدج. */
export async function createRequest(env, user, packageId) {
  const pkg = findTopupPackage(packageId);
  if (!pkg) return { ok: false, error: "الباكدج اللي اخترته مش موجود." };
  const pending = await pendingFor(env, user.id);
  if (pending) return { ok: false, error: "عندك طلب شحن قيد المراجعة بالفعل. استنى قرار الإدارة عليه." };
  const id = newId("top_");
  await run(
    env,
    `INSERT INTO topup_requests (id, user_id, package_id, amount_egp, credit_micros, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    [id, user.id, pkg.id, pkg.egp, egpToMicros(pkg.egp), nowIso()]
  );
  return { ok: true, id };
}

/** إلغاء المستخدم لطلبه المعلق. */
export async function cancelRequest(env, userId, id) {
  if (!id) return false;
  const res = await run(
    env,
    "UPDATE topup_requests SET status = 'canceled', decided_at = ? WHERE id = ? AND user_id = ? AND status = 'pending'",
    [nowIso(), id, userId]
  );
  return changed(res) === 1;
}

/** موافقة أو رفض الأدمن. الموافقة بتضيف الرصيد مرة واحدة بس. */
export async function decideRequest(env, admin, id, approve) {
  const req = await one(env, "SELECT * FROM topup_requests WHERE id = ?", [id]);
  if (!req) return { ok: false, error: "طلب الشحن مش موجود." };
  if (req.status !== "pending") return { ok: false, error: "الطلب ده اتقرر قبل كده." };

  const now = nowIso();
  const status = approve ? "approved" : "rejected";
  // الشرط على status = 'pending' بيمنع الموافقة المزدوجة لو اتنين ضغطوا في نفس اللحظة.
  const upd = await run(
    env,
    "UPDATE topup_requests SET status = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'",
    [status, admin.id, now, id]
  );
  if (changed(upd) !== 1) return { ok: false, error: "الطلب اتقرر في نفس اللحظة من حد تاني." };

  if (approve) {
    const credit = Number(req.credit_micros) || 0;
    await run(env, "UPDATE users SET balance_micros = balance_micros + ?, updated_at = ? WHERE id = ?", [
      credit,
      now,
      req.user_id,
    ]);
  }
  await run(
    env,
    "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      newId("log_"),
      admin.id,
      approve ? "topup_approve" : "topup_reject",
      req.user_id,
      `${req.amount_egp} EGP${approve ? ` → +${req.credit_micros} micros` : ""}`,
      now,
    ]
  );
  return { ok: true, request: req };
}
