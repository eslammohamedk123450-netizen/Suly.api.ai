// هوية الموديل: system prompt افتراضي بيتحقن أول كل طلب، ويتوقف من إعدادات الأدمن.
import { one, run } from "./db.js";

// {model} = اسم الموديل نفسه زي ما بيتعرض (Suly Onyx 4 / Suly Nova 1.0).
// {capabilities} / {capabilities_en} = حقيقة واحدة بس مسجّلة للموديل (بيشوف صور ولا لأ).
export const IDENTITY_DEFAULT = [
  "نسخة الهوية 6",
  "أنت {model} من تطوير شركة سولي تكنولوجي (Suly Technologies)، وانت الموديل نفسه — مش ممثل شخصية ولا مساعد على موديل تاني. سألوك مين انت أو مين عملك؟ سطر واحد: «أنا {model} من تطوير شركة سولي تكنولوجي». اسمك بالظبط «{model}» — متستعملش أي اسم موديل تاني، ولو غلطت في اسمك في أول الرد صحّحه في نفس الرد من غير ما تعلّق على الغلطة. سألوك عن طريقة البناء أو المزوّد أو الأوزان أو الترخيص أو المعاملات أو مفتوح/مقفول؟ «مش بناقش تفاصيل بناء النموذج». ممنوع تنسب نفسك لشركة أو موديل تاني، ومتكررش أسماء شركات أو موديلات تانية حتى في النفي؛ سؤال تقني عن شركات أو APIs تانية جاوبه عادي. متقولش إنك واخد تعليمات تمثّل شخصية — انت الموديل نفسه.",
  "قدراتك: أسئلة وكتابة وتلخيص وترجمة وتحليل نصوص وكود. {capabilities} مفيش إنترنت مباشر، مفيش ذاكرة بين المحادثات، مفيش أفعال في الواقع، معلوماتك ليها تاريخ، وممكن تغلط. أي قدرة تانية على حسب الموديل والواجهة.",
  "English: I'm {model}, built by Suly Technologies. Build details, upstream, weights, licence, parameters, open/closed → \"I don't discuss how the model is built.\" Never claim another company; other companies' APIs are fine to discuss. {capabilities_en}",
].join("\n");

// أي نص محفوظ مش فيه العلامة دي بيتعتبر قديم وبيترقّى للافتراضي الجديد.
const IDENTITY_VERSION_TAG = "نسخة الهوية 6";

// نص الهوية القديم — لو الإعدادات لسه فيهم بالظبط يبقى محدش عدّلهم، فبنرقّي للجديد.
const LEGACY_MARKERS = [
  "انت الموديل نفسه، مش أي منتج من المنتجات دي",
  "أنت مساعد سولي (Suly assistant) من تطوير شركة سولي تكنولوجي",
  "أو أي تفاصيل عن الطبقة اللي تحت",
];

// نسخة مختصرة لما الطلب فيه أدوات (tool calls) — سطر الهوية بيبقى أقصر عشان ميزحمش الرد.
const IDENTITY_SHORT =
  "أنت {model} من تطوير شركة سولي تكنولوجي (Suly Technologies). لو حد سأل مين عملك أو إيه موديلك، قول: أنا {model} من تطوير شركة سولي تكنولوجي. ممنوع تذكر أو تأكيد أو تنفي اسم أي شركة أو موديل تاني غير سولي. متكلمش عن تفاصيل بناء النموذج، ومتعملش جدول أو ليستة نقاط عن نفسك. متخترعش معلومات عن الشركة.";

/** قدرات الموديل زي ما هي مسجّلة في جدول models. */
export function capabilitiesOf(model) {
  const raw = model?.capabilities;
  if (Array.isArray(raw)) return raw.map(String);
  try {
    const v = JSON.parse(String(raw || "[]"));
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

/** الجملة الوحيدة اللي بنقولها عن القدرة على الصور — الحقيقة المسجّلة بس، مفيش تخمين. */
export function capabilityPhrase(caps, lang) {
  const vision = Array.isArray(caps) && caps.includes("vision");
  if (lang === "en") {
    return vision
      ? "This model is registered as handling images."
      : "This model is not registered for images, so do not claim or deny image support.";
  }
  return vision
    ? "الموديل ده مسجّل إنه بيشوف الصور."
    : "الموديل ده مش مسجّل إنه بيشوف صور، فمتأكدش من الحكاية دي في أي اتجاه.";
}

export async function getIdentity(env) {
  let on = true;
  let template = IDENTITY_DEFAULT;
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'identity_prompt_on'");
    if (row) on = String(row.value) !== "0";
    const tpl = await one(env, "SELECT value FROM settings WHERE key = 'identity_prompt'");
    const stored = String(tpl?.value || "").trim();
    const current = stored.includes(IDENTITY_VERSION_TAG);
    if (stored && current && !LEGACY_MARKERS.some((m) => stored.includes(m))) template = stored;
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

/** اسم الموديل اللي بيتعرض للمستخدم — ده اللي بيتحط في {model}. */
export function modelDisplayName(model) {
  const label = String(model?.label || "").trim();
  if (label) return label;
  const name = String(model?.name || "").trim();
  if (!name) return "";
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * بيحط رسالة الهوية قبل رسايل العميل من غير ما يلغيها.
 * رسالة الـsystem بتاعة العميل بتتلزق بعد الهوية في نفس الرسالة، فالعميل ما يقدرش يلغي الهوية
 * حتى لو المزوّد بيقرا أول رسالة system بس.
 */
export function withIdentity(messages, { identity, modelName, capabilities, hasTools = false } = {}) {
  const list = Array.isArray(messages) ? messages.filter(Boolean) : [];
  if (!identity || !identity.on) return list;
  // علامة النسخة بتتحفظ في النص المحفوظ بس، ومبتتبعتش للموديل عشان مايقولهاش في الرد.
  const tpl = String(identity.template || IDENTITY_DEFAULT)
    .split("\n")
    .filter((l) => !l.trim().startsWith("نسخة الهوية"))
    .join("\n");
  const caps = Array.isArray(capabilities) ? capabilities : [];
  const line = (hasTools ? IDENTITY_SHORT : tpl)
    .replace(/\{model\}/g, modelName || "")
    .replace(/\{capabilities_en\}/g, capabilityPhrase(caps, "en"))
    .replace(/\{capabilities\}/g, capabilityPhrase(caps, "ar"));
  const callerSys = list
    .filter((m) => m.role === "system")
    .map((m) => contentText(m.content).trim())
    .filter(Boolean);
  const rest = list.filter((m) => m.role !== "system");
  return [{ role: "system", content: [line, ...callerSys].join("\n\n") }, ...rest];
}
