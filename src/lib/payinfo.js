// بيانات التحويل اليدوي اللي بتظهر للمستخدم في صفحة الشحن — كلها بتتعدل من إعدادات الأدمن.
// مفيش أي رقم مكتوب في الكود: لو الأدمن ما حفظش حاجة، الصفحة بتقول "هتظهر قريبًا".
import { all, run } from "./db.js";

const KEYS = ["pay_wallet_number", "pay_wallet_name", "pay_instapay", "pay_bank_name", "pay_bank_account", "pay_bank_holder", "pay_notes"];

export async function getPayInfo(env) {
  const out = { pay_wallet_number: "", pay_wallet_name: "", pay_instapay: "", pay_bank_name: "", pay_bank_account: "", pay_bank_holder: "", pay_notes: "" };
  try {
    const rows = await all(env, `SELECT key, value FROM settings WHERE key LIKE 'pay_%'`);
    for (const r of rows) if (KEYS.includes(r.key)) out[r.key] = String(r.value || "");
  } catch (e) {}
  return out;
}

export async function savePayInfo(env, data) {
  for (const key of KEYS) {
    if (!(key in data)) continue;
    const value = String(data[key] || "").trim().slice(0, 200);
    await run(env, "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, value]);
  }
  return getPayInfo(env);
}

/** هل فيه بيانات تحويل حقيقية تتقال للمستخدم؟ */
export function hasPayInfo(info) {
  return Boolean(info && (info.pay_wallet_number || info.pay_instapay || info.pay_bank_account));
}
