// طلبات شحن الرصيد: إنشاء، رفع إثبات التحويل، إلغاء، وموافقة/رفض من الأدمن.
// كل الحسابات بالميكرو دولار زي باقي النظام، والمبلغ المعروض بالجنيه المصري.
import { all, one, run, newId, nowIso } from "./db.js";
import { PAY_METHODS, TOPUP_MIN_EGP, TOPUP_MAX_EGP } from "../config.js";
import { egpToMicros } from "./money.js";
import { getPayInfo } from "./payinfo.js";

function changed(res) {
  return Number(res?.meta?.changes ?? res?.meta?.rows_written ?? 0);
}

/**
 * نوع الإيصال بيتعرف من بايتات الملف نفسه، مش من النوع اللي العميل كتبه في الـdata URL.
 * كده أي حاجة مش صورة حقيقية (HTML أو سكريبت متسمّى image/png) بتترفض.
 */
const PROOF_SIGNATURES = [
  { mime: "image/png", sig: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/jpeg", sig: [0xff, 0xd8, 0xff] },
  { mime: "image/webp", sig: [0x52, 0x49, 0x46, 0x46], at: 8, sig2: [0x57, 0x45, 0x42, 0x50] },
];

function base64ToBytes(clean) {
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function sniffImageMime(bytes) {
  for (const s of PROOF_SIGNATURES) {
    let hit = bytes.length >= s.sig.length;
    for (let i = 0; hit && i < s.sig.length; i++) if (bytes[i] !== s.sig[i]) hit = false;
    if (hit && s.sig2) {
      const at = s.at || 0;
      if (bytes.length < at + s.sig2.length) hit = false;
      else for (let i = 0; hit && i < s.sig2.length; i++) if (bytes[at + i] !== s.sig2[i]) hit = false;
    }
    if (hit) return s.mime;
  }
  return null;
}

/** ملاحظة نصية بس: وسوم HTML وعلامات التحكم بتتشال قبل التخزين (والصفحات بتهرّبها كمان وقت العرض). */
function cleanNote(note) {
  return String(note || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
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

/** طلب واحد بمعرّفه أو بكود الطلب اللي بيتقال للمستخدم — بشرط يكون بتاع نفس المستخدم. */
export async function requestFor(env, userId, ref) {
  const raw = String(ref || "").trim();
  if (!raw) return null;
  if (/^suly-/i.test(raw)) {
    return await one(env, "SELECT * FROM topup_requests WHERE user_id = ? AND UPPER(code) = ?", [userId, raw.toUpperCase()]);
  }
  return await one(env, "SELECT * FROM topup_requests WHERE id = ? AND user_id = ?", [raw, userId]);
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
  const noteText = cleanNote(note);
  await run(
    env,
    `INSERT INTO topup_requests (id, user_id, package_id, amount_egp, credit_micros, status, method, sender, code, note, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
    [id, user.id, "custom", rounded, egpToMicros(rounded), methodKey, from, makeCode(), noteText, nowIso()]
  );
  return { ok: true, id };
}

/**
 * يفحص إيصال التحويل (حجم + نوع من البايتات) قبل أي كتابة في القاعدة.
 * بيرجع { ok:true, mime, bytes, data } أو { ok:false, error }.
 */
export function validateProof(data) {
  const clean = String(data || "").replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!clean) return { ok: false, error: "الصورة مش وصلت. جرّب ترفعها تاني." };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean) || clean.length % 4 !== 0) {
    return { ok: false, error: "ملف الإيصال مش صورة صالحة. ارفع صورة PNG أو JPG أو WebP." };
  }
  const bytes = Math.floor((clean.length * 3) / 4);
  if (bytes > 900 * 1024) return { ok: false, error: "الصورة كبيرة. جرّب صورة أصغر." };
  // النوع من بايتات الملف: data:image/png على محتوى HTML بيترفض هنا.
  let mime = null;
  try {
    mime = sniffImageMime(base64ToBytes(clean));
  } catch {
    mime = null;
  }
  if (!mime) return { ok: false, error: "الإيصال لازم يكون صورة PNG أو JPG أو WebP." };
  return { ok: true, mime, bytes, data: clean };
}

/** رفع صورة إثبات التحويل — الطلب بيتحول لحالة "بانتظار المراجعة". */
export async function attachProof(env, userId, id, { data } = {}) {
  const req = await requestFor(env, userId, id);
  if (!req) return { ok: false, error: "الطلب مش موجود." };
  if (!["pending", "review"].includes(req.status)) return { ok: false, error: "الطلب ده اتقفل ومينفعش يترفع له إيصال." };
  const check = validateProof(data);
  if (!check.ok) return check;
  const type = check.mime;
  const bytes = check.bytes;
  const clean = check.data;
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

/** إلغاء المستخدم لطلبه المفتوح — بالكود اللي شايفه في صفحته أو بالمعرّف الداخلي. */
export async function cancelRequest(env, userId, ref) {
  const raw = String(ref || "").trim();
  if (!raw) return false;
  const byCode = /^suly-/i.test(raw);
  const res = await run(
    env,
    byCode
      ? `UPDATE topup_requests SET status = 'canceled', decided_at = ? WHERE user_id = ? AND UPPER(code) = ? AND status IN ${OPEN}`
      : `UPDATE topup_requests SET status = 'canceled', decided_at = ? WHERE id = ? AND user_id = ? AND status IN ${OPEN}`,
    byCode ? [nowIso(), userId, raw.toUpperCase()] : [nowIso(), raw, userId]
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
