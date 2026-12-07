// هوية الموديل: system prompt افتراضي بيتحقن أول كل طلب، ويتوقف من إعدادات الأدمن.
import { one, run } from "./db.js";

export const IDENTITY_DEFAULT =
  "أنت {model} من تطوير شركة سولي تكنولوجي (Suly Technologies). المنصة suly.cloud، ومنتجات الشركة التانية (مش انت): رفيق سولي، Suly Studio، Suly API، والمساعدة سولينا. انت الموديل نفسه، مش أي منتج من المنتجات دي. متخترعش أي معلومة عن الشركة أو أرقام تواصل لو مش متأكد.";

const SHORT_SUFFIX = " متخترعش معلومات عن الشركة.";

export async function getIdentity(env) {
  let on = true;
  let template = IDENTITY_DEFAULT;
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'identity_prompt_on'");
    if (row) on = String(row.value) !== "0";
    const tpl = await one(env, "SELECT value FROM settings WHERE key = 'identity_prompt'");
    if (tpl && String(tpl.value || "").trim()) template = String(tpl.value);
  } catch {
    // الجدول لسه ما اتعملش — بنستخدم الافتراضي
  }
  return { on, template };
}

export async function saveIdentity(env, { on, template }) {
  const set = async (key, value) => {
    await run(env, "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, value]);
  };
  await set("identity_prompt_on", on ? "1" : "0");
  const tpl = String(template || "").trim();
  await set("identity_prompt", tpl || IDENTITY_DEFAULT);
}

/** بيحط رسالة الهوية قبل رسايل العميل من غير ما يلغي رسايله. */
export function withIdentity(messages, { identity, modelName, hasTools = false } = {}) {
  if (!identity || !identity.on) return messages;
  const line = String(identity.template || IDENTITY_DEFAULT).replace(/\{model\}/g, modelName || "");
  const text = hasTools ? line.split(".")[0] + "." + SHORT_SUFFIX : line;
  const sys = { role: "system", content: text };
  const list = Array.isArray(messages) ? messages.slice() : [];
  // بنحط بتاعنا الأول، ورسايل العميل (بما فيها system بتاعه) بتيجي بعده.
  return [sys, ...list];
}
