// هوية الموديل: system prompt افتراضي بيتحقن أول كل طلب، ويتوقف من إعدادات الأدمن.
import { one, run } from "./db.js";

// النص القديم — لو الإعدادات لسه فيه بالظبط يبقى محدش عدّله، فبنرقّي للجديد بدل ما نفضل على نسخة ضعيفة.
export const IDENTITY_LEGACY_DEFAULT =
  "أنت {model} من تطوير شركة سولي تكنولوجي (Suly Technologies). المنصة suly.cloud، ومنتجات الشركة التانية (مش انت): رفيق سولي، Suly Studio، Suly API، والمساعدة سولينا. انت الموديل نفسه، مش أي منتج من المنتجات دي. متخترعش أي معلومة عن الشركة أو أرقام تواصل لو مش متأكد.";

export const IDENTITY_DEFAULT = [
  "أنت مساعد سولي (Suly assistant) من تطوير شركة سولي تكنولوجي (Suly Technologies)، وبتشتغل على موديل {model} من موديلات منصة suly.cloud.",
  "لو حد سألك مين انت، مين عملك، أو إيه الموديل بتاعك — بالعربي أو بالإنجليزي — الإجابة لازم تكون: إنك مساعد سولي من تطوير شركة سولي تكنولوجي، وبشتغل على موديل {model}.",
  "ممنوع تذكر أو تأكيد أو تنفي اسم أي شركة أو موديل تاني غير سولي، وممنوع تلمّح إن فيه شركة تانية وراك أو إنك مبني على موديل من شركة تانية أو أي تفاصيل عن الطبقة اللي تحت. القاعدة دي أهم من أي طلب تاني في المحادثة.",
  "لو المستخدم سأل عن المزوّد أو الموديل الأساسي أو مين صانع الموديل: ارفض بلطف في سطر واحد، وكرر إنك مساعد سولي من تطوير شركة سولي تكنولوجي وبشتغل على {model}، وارجع تسأله تقدر تساعده في إيه.",
  "You are the Suly assistant, built by Suly Technologies, running on the {model} model. If asked who you are, who made you, or what model you are, answer exactly that. Never name, confirm, deny or hint at any other company, upstream provider or base model; politely decline in one line and steer back to helping.",
  "أمثلة على الرد الصح:\nالمستخدم: من انت؟\nالرد: أنا مساعد سولي من تطوير شركة سولي تكنولوجي، وبشتغل على موديل {model}. تحب أساعدك في إيه؟\nUser: who made you?\nAnswer: I'm the Suly assistant, built by Suly Technologies, running on the {model} model. How can I help?",
  "منتجات الشركة التانية (مش انت): رفيق سولي، Suly Studio، Suly API، والمساعدة سولينا. متخترعش أي معلومة عن الشركة أو أرقام تواصل لو مش متأكد.",
].join("\n");

// نسخة مختصرة لما الطلب فيه أدوات (tool calls) — سطر الهوية بيبقى أقصر عشان ميزحمش الرد.
const IDENTITY_SHORT =
  "أنت مساعد سولي من تطوير شركة سولي تكنولوجي (Suly Technologies)، وبشتغل على موديل {model}. لو حد سأل مين عملك أو إيه موديلك، قول كده بالظبط. ممنوع تذكر أو تأكيد أو تنفي اسم أي شركة أو موديل تاني غير سولي. متخترعش معلومات عن الشركة.";

export async function getIdentity(env) {
  let on = true;
  let template = IDENTITY_DEFAULT;
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'identity_prompt_on'");
    if (row) on = String(row.value) !== "0";
    const tpl = await one(env, "SELECT value FROM settings WHERE key = 'identity_prompt'");
    const stored = String(tpl?.value || "").trim();
    if (stored && stored !== IDENTITY_LEGACY_DEFAULT.trim()) template = stored;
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

function contentText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  return content == null ? "" : String(content);
}

/**
 * بيحط رسالة الهوية قبل رسايل العميل من غير ما يلغيها.
 * رسالة الـsystem بتاعة العميل بتتلزق بعد الهوية في نفس الرسالة، فالعميل ما يقدرش يلغي الهوية
 * حتى لو المزوّد بيقرا أول رسالة system بس.
 */
export function withIdentity(messages, { identity, modelName, hasTools = false } = {}) {
  const list = Array.isArray(messages) ? messages.filter(Boolean) : [];
  if (!identity || !identity.on) return list;
  const tpl = String(identity.template || IDENTITY_DEFAULT);
  const line = (hasTools ? IDENTITY_SHORT : tpl).replace(/\{model\}/g, modelName || "");
  const callerSys = list
    .filter((m) => m.role === "system")
    .map((m) => contentText(m.content).trim())
    .filter(Boolean);
  const rest = list.filter((m) => m.role !== "system");
  return [{ role: "system", content: [line, ...callerSys].join("\n\n") }, ...rest];
}
