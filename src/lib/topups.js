// طلبات شحن الرصيد: إنشاء، رفع إثبات التحويل، إلغاء، وموافقة/رفض من الأدمن.
// كل الحسابات بالميكرو دولار زي باقي النظام، والمبلغ المعروض بالجنيه المصري.
import { all, one, run, newId, nowIso } from "./db.js";
import { PAY_METHODS, TOPUP_MIN_EGP, TOPUP_MAX_EGP } from "../config.js";
import { egpToMicros } from "./money.js";
import { getPayInfo } from "./payinfo.js";

function changed(res) {
  return Number(res?.meta?.changes ?? res?.meta?.rows_written ?? 0);
}

const OPEN = "('pending','review')";

/** كود طلب قصير بيتقال للمستخدم وللأدمن. */
function makeCode() {
  const abc = "ACDEFGHJKLMNPQRTUVWXY34679";
  let out = "";
  for (let i = 0; i < 5; i++) out += abc[Math.floor(Math.random() * abc.length)];
  return `SULY-${out}`;
}

export function methodLabel(key) {
  const m = PAY_METHODS.find((x) => x.key === key);
  return m ? m.label : "";
}

/** الطلب المفتوح بتاع المستخدم (واحد بالكتير). */
export async function pendingFor(env, userId) {
  return await one(
    env,
    `SELECT * FROM topup_requests WHERE user_id = ? AND status IN ${OPEN} ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
}

/** طلب واحد بمعرّفه — بشرط يكون بتاع نفس المستخدم. */
export async function requestFor(env, userId, id) {
  if (!id) return null;
  return await one(env, "SELECT * FROM topup_requests WHERE id = ? AND user_id = ?", [id, userId]);
}

/** آخر الطلبات اللي اتقررت (موافقة/رفض/إلغاء). */
export async function historyFor(env, userId, limit = 5) {
  return await all(
    env,
    `SELECT * FROM topup_requests WHERE user_id = ? AND status NOT IN ${OPEN} ORDER BY created_at DESC LIMIT ?`,
    [userId, limit]
  );
}

/** إنشاء طلب شحن: مبلغ حر بين الحد الأدنى والأقصى + طريقة التحويل + رقم المحوّل. */
export async function createRequest(env, user, { egp, method, sender, note } = {}) {
  const amount = Number(String(egp || "").replace(/,/g, "").trim());
  if (!Number.isFinite(amount)) return { ok: false, error: "اكتب مبلغ صحيح بالجنيه." };
  if (amount < TOPUP_MIN_EGP) return { ok: false, error: `الحد الأدنى للشحن ${TOPUP_MIN_EGP} ج.م.` };
  if (amount > TOPUP_MAX_EGP) return { ok: false, error: `الحد الأقصى للشحن ${TOPUP_MAX_EGP} ج.م.` };
  const methodKey = String(method || "").trim();
  if (!PAY_METHODS.some((m) => m.key === methodKey)) return { ok: false, error: "اختار طريقة الدفع الأول." };
  const pay = await getPayInfo(env);
  const ready = { wallet: Boolean(pay.pay_wallet_number), instapay: Boolean(pay.pay_instapay), bank: Boolean(pay.pay_bank_account) };
  if (Object.values(ready).some(Boolean) && !ready[methodKey]) {
    return { ok: false, error: "طريقة الدفع دي مش متاحة دلوقتي. اختار طريقة تانية." };
  }
  const from = String(sender || "").replace(/\D/g, "");
  if (!/^01\d{9}$/.test(from)) return { ok: false, error: "رقم المحفظة اللي هتحوّل منه لازم يكون ١١ رقم ويبدأ بـ 01." };

  const open = await pendingFor(env, user.id);
  if (open) return { ok: false, error: "عندك طلب شحن مفتوح بالفعل. كمّله أو الغيه الأول." };

  const id = newId("top_");
  const rounded = Math.round(amount * 100) / 100;
  const noteText = String(note || "").trim().slice(0, 300);
  await run(
    env,
    `INSERT INTO topup_requests (id, user_id, package_id, amount_egp, credit_micros, status, method, sender, code, note, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
    [id, user.id, "custom", rounded, egpToMicros(rounded), methodKey, from, makeCode(), noteText, nowIso()]
  );
  return { ok: true, id };
}

/** رفع صورة إثبات التحويل — الطلب بيتحول لحالة "بانتظار المراجعة". */
export async function attachProof(env, userId, id, { mime, data } = {}) {
  const req = await requestFor(env, userId, id);
  if (!req) return { ok: false, error: "الطلب مش موجود." };
  if (!["pending", "review"].includes(req.status)) return { ok: false, error: "الطلب ده اتقفل ومينفعش يترفع له إيصال." };
  const clean = String(data || "").replace(/^data:[^;]+;base64,/, "");
  if (!clean) return { ok: false, error: "الصورة مش وصلت. جرّب ترفعها تاني." };
  const bytes = Math.floor((clean.length * 3) / 4);
  if (bytes > 900 * 1024) return { ok: false, error: "الصورة كبيرة. جرّب صورة أصغر." };
  const type = /^image\/(jpeg|png|webp)$/.test(String(mime || "")) ? String(mime) : "image/jpeg";
  const now = nowIso();
  await run(
    env,
    `INSERT INTO topup_proofs (topup_id, mime, bytes, data, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(topup_id) DO UPDATE SET mime = excluded.mime, bytes = excluded.bytes, data = excluded.data, created_at = excluded.created_at`,
    [id, type, bytes, clean, now]
  );
  await run(env, "UPDATE topup_requests SET status = 'review', proof_at = ?, proof_mime = ?, proof_bytes = ? WHERE id = ?", [
    now,
    type,
    bytes,
    id,
  ]);
  return { ok: true };
}

/** إيصال طلب معيّن — للأدمن بس (الراوت بيتأكد من الصلاحية قبل ما ينده). */
export async function proofFor(env, id) {
  return await one(env, "SELECT * FROM topup_proofs WHERE topup_id = ?", [id]);
}

/** إلغاء المستخدم لطلبه المفتوح. */
export async function cancelRequest(env, userId, id) {
  if (!id) return false;
  const res = await run(
    env,
    `UPDATE topup_requests SET status = 'canceled', decided_at = ? WHERE id = ? AND user_id = ? AND status IN ${OPEN}`,
    [nowIso(), id, userId]
  );
  return changed(res) === 1;
}

/** موافقة أو رفض الأدمن. الموافقة بتضيف الرصيد مرة واحدة بس. */
export async function decideRequest(env, admin, id, approve, reason = "") {
  const req = await one(env, "SELECT * FROM topup_requests WHERE id = ?", [id]);
  if (!req) return { ok: false, error: "طلب الشحن مش موجود." };
  if (!["pending", "review"].includes(req.status)) return { ok: false, error: "الطلب ده اتقرر قبل كده." };

  const now = nowIso();
  const status = approve ? "approved" : "rejected";
  const note = String(reason || "").trim().slice(0, 300);
  if (!approve && !note) return { ok: false, error: "سبب الرفض مطلوب." };
  // الشرط على الحالة بيمنع الموافقة المزدوجة لو اتنين ضغطوا في نفس اللحظة.
  const upd = await run(
    env,
    `UPDATE topup_requests SET status = ?, decided_by = ?, decided_at = ?, reject_reason = ? WHERE id = ? AND status IN ${OPEN}`,
    [status, admin.id, now, approve ? null : note, id]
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
      `${req.amount_egp} EGP · ${req.code || req.id}${approve ? ` → +${req.credit_micros} micros` : ` · رفض: ${note}`}`,
      now,
    ]
  );

  // إشعار تلقائي للمستخدم على نفس جدول الإشعارات (الجرس).
  const amount = Number(req.amount_egp || 0);
  const amountLabel = `${Number.isInteger(amount) ? amount : amount.toFixed(2)} ج.م`;
  try {
    await run(
      env,
      "INSERT INTO notifications (id, user_id, kind, title, body, link, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      approve
        ? [
            newId("ntf_"),
            req.user_id,
            "topup",
            "تم قبول الشحن",
            `اتضاف ${amountLabel} لمحفظتك (طلب ${req.code || req.id.slice(-6)}). تقدر تشوف الرصيد والاستخدام من لوحتك.`,
            "/billing",
            now,
            admin.id,
          ]
        : [
            newId("ntf_"),
            req.user_id,
            "reject",
            "طلب الشحن اترفض",
            `طلب شحن ${amountLabel} (${req.code || req.id.slice(-6)}) اترفض. السبب: ${note}`,
            "/billing",
            now,
            admin.id,
          ]
    );
  } catch (e) {
    console.log("topup notif", e && e.message);
  }
  return { ok: true, request: req };
}
