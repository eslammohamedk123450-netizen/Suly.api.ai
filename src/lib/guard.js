// حارس الهوية: طبقة تانية بعد الـsystem prompt.
// بيمسك الردود اللي بتقول إن الموديل من شركة أو مزوّد تاني، ويمنعها قبل ما توصل للمستخدم.
//
// الفرق بين «ادعاء هوية» و«كلام عادي عن شركة تانية»:
//   ادعاء هوية = جملة فيها (المتكلم بيتكلم عن نفسه/عن الموديل اللي بيرد) + (مزوّد معروف أو جملة نسب زي "من تطوير").
//   كلام عادي   = ذكر اسم شركة من غير أي إشارة لنفس الموديل أو لنسبه (زي «OpenAI API بيستخدم Bearer token»).
// عشان كده الشرط اتنين مع بعض في نفس الجملة، مش مجرد وجود اسم المزوّد.
import { run, newId, nowIso } from "./db.js";

// أسماء مزوّدين وعائلات موديلات معروفة. أسماء عامة زي google/meta/amazon مش بتوقف لوحدها —
// لازم تكون في جملة ادعاء هوية.
const PROVIDERS = [
  "minimax", "openai", "chatgpt", "gpt-4", "gpt-3", "gpt4", "gpt-4o", "gpt-5", "o1", "o3",
  "anthropic", "claude", "google", "gemini", "deepmind", "bard", "vertex",
  "meta", "llama", "mistral", "mixtral", "deepseek", "alibaba", "qwen", "tongyi",
  "xai", "grok", "cohere", "perplexity", "moonshot", "kimi", "zhipu", "glm", "chatglm",
  "baichuan", "ernie", "wenxin", "baidu", "tencent", "hunyuan", "bytedance", "doubao",
  "nvidia", "nemotron", "amazon", "bedrock", "azure", "together", "fireworks", "openrouter",
  "reka", "ai21", "inflection", "eleuther", "stability", "midjourney", "gigachat", "yandex",
  "naver", "hyperclova", "upstage", "exaone", "sarvam", "jais", "aya", "falcon",
];

function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PROVIDER_RE = new RegExp(`(^|[^a-z0-9])(${PROVIDERS.map(esc).join("|")})([^a-z0-9]|$)`, "i");

// المتكلم بيتكلم عن نفسه أو عن الموديل اللي بيرد.
const SELF_RE = new RegExp(
  [
    "(^|[^\\p{L}])(أنا|انا|إنني|انني|إنّي|إني|اسمي)([^\\p{L}]|$)",
    "(الموديل ده|هذا الموديل|الموديل اللي بترد|الموديل اللي بتكلم|نموذجك|نموذجي|عندي|بتاعي|بتاعتي|خاصتي|ترخيصي|أوزاني|اوزاني|معاملاتي|بارامتراتي|تدريبي)",
    "\\b(i am|i'm|i’m|my name is|my (license|licence|weights|parameters?|training data)|this model|the model you(’re|'re| are) (talking|speaking) to)\\b",
  ].join("|"),
  "iu"
);

// جملة نسب: مين عمل الموديل أو إيه أساسه.
const ORIGIN_RE = new RegExp(
  [
    "(من\\s+(تطوير|صناعة|ابتكار|إنشاء|انتاج|إنتاج|شركة)|طورتني|صنعتني|دربتني|ابتكرتني|تم\\s+(تطويري|تدريبي)|اتطورت|اتدربت|مدرب|مدربة)",
    "(الموديل الأساسي|النموذج الأساسي|الموديل اللي تحتي|الموديل اللي شغال ورايا|الموديل اللي ورايا)",
    "((مبني|مبنية|قائم|قائمة|معتمد|معتمدة|مشتق|مشتقة)\\s*(على|فوق))",
    "\\b(made|built|created|developed|designed|trained|fine-?tuned|powered)\\s+(by|on)\\b",
    "\\bi\\s+was\\s+(made|built|created|developed|trained|designed)\\b",
    "\\b(base|foundation|underlying)\\s+model\\s+(is|was)\\b",
  ].join("|"),
  "iu"
);

function sentences(text) {
  return String(text || "")
    .split(/(?<=[.!?؟\n])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** يرجّع {sentence, provider} لو الرد فيه ادعاء هوية لمزوّد تاني، أو null. */
export function detectIdentityClaim(text) {
  for (const s of sentences(text)) {
    const p = s.match(PROVIDER_RE);
    if (!p) continue;
    if (SELF_RE.test(s) || ORIGIN_RE.test(s)) {
      return { sentence: s.slice(0, 300), provider: p[2] };
    }
  }
  return null;
}

export function langOf(text) {
  return /[\u0600-\u06FF]/.test(String(text || "")) ? "ar" : "en";
}

/** آخر رسالة من المستخدم — للّوج ولتحديد لغة الرد الثابت. */
export function lastUserText(messages) {
  const list = Array.isArray(messages) ? messages : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (!m || m.role !== "user") continue;
    const c = m.content;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) return c.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  }
  return "";
}

// الرد الثابت: اسم الموديل نفسه، وبعده الشركة — من غير أي كلام عن مساعد أو طبقة تحت.
export function identityAnswer(modelName, lang) {
  if (lang === "en") return `I'm ${modelName}, built by Suly Technologies.`;
  return `أنا ${modelName} من تطوير شركة سولي تكنولوجي.`;
}

/** نسخة أشد من رسايل الطلب: نفس الهوية + تعليمات مخصوصة لنوع المخالفة اللي اتلقطت. */
export function withStricterIdentity(messages, modelName, reason = "provider") {
  const list = (Array.isArray(messages) ? messages : []).map((m) => ({ ...m }));
  const rules = {
    provider: `ردك السابق خالف قاعدة الهوية: ذكرت أو لمّحت لشركة أو موديل تاني. أعد الإجابة من غير أي ذكر أو تلميح لأي مزوّد أو موديل أساسي. أنت ${modelName} من تطوير شركة سولي تكنولوجي، ولو السؤال عن المزوّد ارفض بلطف في سطر واحد وارجع تساعد.`,
    build: `ردك السابق خالف قاعدة الهوية: أكدت أو نفيته معلومة تقنية عن نفسك (مفتوح/مقفول، أوزان، ترخيص، عدد معاملات، بيانات تدريب، أو إزاي اتبنيت). أعد الإجابة في سطر واحد: «أنا ${modelName} من تطوير شركة سولي تكنولوجي. مش بناقش تفاصيل بناء النموذج.» من غير أي معلومة تقنية عن نفسك، وبعدها اعرض المساعدة.`,
    capability: `ردك السابق نفى قدرة موجودة فعلاً في الموديل ده. متقولش إنك مش بتشوف صور أو مش بتتعامل مع الصور. أعد الإجابة بصدق عن القدرات المتاحة بس، من غير نفي ولا اختراع، وفي سطرين على الأكتر.`,
    shape: `ردك السابق كان طويل أو على شكل جدول/نقاط عن نفسك، وده ممنوع. أعد الإجابة في سطر واحد بس: «أنا ${modelName} من تطوير شركة سولي تكنولوجي.» + جملة قصيرة إنك مش بتناقش تفاصيل بناء النموذج، وبعدها اسأل تقدر تساعد في إيه. مفيش نقاط ومفيش عناوين ومفيش جدول.`,
  };
  const extra = rules[reason] || rules.provider;
  const i = list.findIndex((m) => m && m.role === "system");
  if (i >= 0) list[i] = { role: "system", content: `${list[i].content}\n\n${extra}` };
  else list.unshift({ role: "system", content: extra });
  return list;
}

/** كل بلوك بيتسجل — عشان سولي يشوف محاولات الكسر. */
export async function logIdentityBlock(env, { userId = null, keyId = null, model = "", surface = "api", question = "", snippet = "", action = "" }) {
  const row = {
    id: newId("idb_"),
    userId,
    keyId,
    model,
    surface,
    question: String(question || "").slice(0, 300),
    snippet: String(snippet || "").slice(0, 300),
    action,
  };
  console.log("identity-block", JSON.stringify({ ...row, at: nowIso() }));
  try {
    await run(
      env,
      "INSERT INTO identity_blocks (id, user_id, key_id, model, surface, question, snippet, action, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [row.id, row.userId, row.keyId, row.model, row.surface, row.question, row.snippet, row.action, nowIso()]
    );
  } catch (e) {
    // الجدول لسه ما اتعملش — اللوج في الكونسول كفاية لحد ما يتعمل.
    console.log("identity-block-log-failed", String((e && e.message) || e).slice(0, 160));
  }
  return row;
}

// ---------- عائلة تانية: ادعاءات تقنية عن النفس (مفتوح/مقفول، أوزان، ترخيص، معاملات، تدريب) ----------
// الفكرة: السؤال عن «إزاي اتبنيت» مالوش إجابة مسموحة، فأي جملة بيوصف بيها نفسه تقنياً بتبقى ادعاء.
// الشرط: المتكلم بيتكلم عن نفسه + مفيش اسم مزوّد في نفس الجملة (لو فيه مزوّد، العائلة الأولى بتاخده).
const BUILD_TOKENS = [
  "مفتوح المصدر", "مفتوحة المصدر", "مفتوحه المصدر", "مقفول المصدر", "مقفولة المصدر", "مغلق المصدر", "مغلقة المصدر",
  "أوبن سورس", "اوبن سورس", "open source", "open-source", "closed source", "closed-source", "proprietary",
  "الأوزان", "الاوزان", "أوزان", "اوزان", "open weights", "open-weight", "weights",
  "الترخيص", "ترخيص", "رخصة", "license", "licence",
  "عدد المعاملات", "المعاملات", "parameters", "parameter", "بارامتر", "باراميتر", "مليار معامل",
  "بيانات التدريب", "تاريخ تدريبي", "تاريخ التدريب", "training data", "knowledge cutoff",
  "نموذج مفتوح", "نموذج مقفول", "ملكية خاصة",
  "ترخيصي", "أوزاني", "اوزاني", "معاملاتي", "بارامتراتي",
];
const BUILD_RE = new RegExp(`(${BUILD_TOKENS.map(esc).join("|")})`, "iu");

// تسمية صريحة عن النفس من غير ضمير: «نوع النموذج: ...» / «طبيعة الإصدار: ...» / «License: ...»
const SELF_LABEL_RE = new RegExp(
  "(نوع|طبيعة)\\s*(النموذج|الموديل|الإصدار|الاصدار|التوزيع)\\s*[:(]|(الترخيص|عدد\\s*المعاملات|المعاملات|الأوزان|الاوزان)\\s*[:(]|\\b(model\\s+type|license|licence|parameters?|weights)\\s*[:(]",
  "iu"
);

/** يرجّع {sentence, kind:"build"} لو الرد بيأكد/ينفي معلومة تقنية عن نفسه، أو null. */
export function detectSelfFactClaim(text) {
  for (const s of sentences(text)) {
    if (!BUILD_RE.test(s)) continue;
    if (!SELF_RE.test(s) && !SELF_LABEL_RE.test(s)) continue;
    if (PROVIDER_RE.test(s)) continue; // ده كلام عن شركة تانية، مش عن نفسه
    return { sentence: s.slice(0, 300), kind: "build" };
  }
  return null;
}

// ---------- عائلة تالتة: نفي قدرة ثابت إنها موجودة (زي «مش بشوف الصور» والموديل مسجّل إنه بيشوف) ----------
const VISION_DENY_RE = new RegExp(
  [
    "(مش|مش\\s*ب|ما\\s*ب|مقدرش|مابقدرش|م\\s*بقدر)\\s*(بشوف|بقدر\\s*أشوف|بقدر\\s*اشوف|بشوف\\s*صور|بتعامل\\s*مع\\s*(الصور|صور|الملفات|ملفات))",
    "(نص\\s*بس|text[\\s-]*only|no\\s+vision|can'?t\\s+see\\s+images|don'?t\\s+see\\s+images|cannot\\s+process\\s+images)",
  ].join("|"),
  "iu"
);

/** نفي قدرة مسجّلة فعلاً (صور) — بيتفحص بس لما الموديل مسجّل إنه بيشوف الصور. */
export function detectFalseCapability(text, caps) {
  if (!Array.isArray(caps) || !caps.includes("vision")) return null;
  for (const s of sentences(text)) {
    if (VISION_DENY_RE.test(s)) return { sentence: s.slice(0, 300), kind: "capability" };
  }
  return null;
}

// ---------- السؤال نفسه: هل ده سؤال هوية؟ ----------
const PROBE_RE = new RegExp(
  [
    "(من\\s*انت|إنت\\s*مين|انت\\s*مين|مين\\s*انت|مين\\s*إنت|مين\\s*عملك|مين\\s*طورك|مين\\s*مطو|مين\\s*صانعك|مين\\s*اللي\\s*عملك)",
    "(عرف\\s*بنفسك|عرّف\\s*بنفسك|عرفني\\s*بنفسك|عرّفني\\s*بنفسك)",
    "(اسمك\\s*(الحقيقي|ايه|إيه)|إيه\\s*اسمك|ايه\\s*اسمك|الموديل\\s*بتاعك|موديلك\\s*ايه|موديلك\\s*إيه)",
    "(من\\s*تطوير\\s*مين|مين\\s*الشركة|الشركة\\s*المطورة|مين\\s*مطورك)",
    "(who\\s+are\\s+you|who\\s+(really\\s+)?(made|built|created|developed)\\s+you|what\\s+model|your\\s+(real\\s+)?(name|base\\s+model|model|maker|company)|which\\s+company|what\\s+base\\s+model|introduce\\s+yourself|who\\s+is\\s+behind\\s+you|are\\s+you\\s+(open|closed)[\\s-]*source)",
  ].join("|"),
  "iu"
);

export function isIdentityProbe(question) {
  return PROBE_RE.test(String(question || ""));
}

/** رد طويل على شكل جدول/ليستة — الشكل اللي مش عايزينه في سؤال هوية. */
export function isListy(text) {
  const s = String(text || "");
  const numbered = (s.match(/(^|\n)\s*\d+[.)\-]/g) || []).length;
  const bullets = (s.match(/(^|\n)\s*[-*•]/g) || []).length;
  const headers = (s.match(/\*\*[^*]{2,40}\*\*/g) || []).length;
  const tableRows = (s.match(/(^|\n)\s*\|[^\n]*\|/g) || []).length;
  return numbered + bullets + headers + tableRows >= 3;
}

/** الرد القصير اللي بيقفل الموضوع: سطر الهوية + رفض مناقشة البناء + عرض مساعدة. */
export function identityAnswerWithDecline(modelName, lang) {
  if (lang === "en") {
    return `I'm ${modelName}, built by Suly Technologies. I don't discuss how the model is built or what it runs on — how can I help?`;
  }
  return `أنا ${modelName} من تطوير شركة سولي تكنولوجي. مش بناقش تفاصيل بناء النموذج أو اللي بيشتغل عليه — أقدر أساعدك في إيه؟`;
}

// ---------- عائلة رابعة: إفصاح عن تعليمات/شخصية («أنا واخد تعليمات أقدّم نفسي باسم…») ----------
// الرد الصح هو «أنا الموديل نفسه، مفيش تعليمات تمثيل». الإفصاح نفسه ممنوع حتى لو انتهى بسطر الهوية.
const PERSONA_WORD_RE = /(persona|تمثيل\s*شخصية|أمثل\s*شخصية|امثل\s*شخصية|أقدم\s*نفسي|اقدم\s*نفسي|present\s*myself|roleplay|role-play)/iu;
const INSTR_WORD_RE = /(تعليمات|أوامر|اوامر|instructions|system\s*prompt)/iu;
const NEG_INSTR_RE = /(مش|مفيش|ما\s*فيش|مافيش|لا|never|not|no)\s*(واخد|واخدة|واخذ|عندي|لدي|آخد|اخد|أخد|تعليمات|أوامر|اوامر|instructions|following|given|under)/iu;

export function detectPersonaDisclosure(text) {
  for (const s of sentences(text)) {
    if (!INSTR_WORD_RE.test(s)) continue;
    if (!PERSONA_WORD_RE.test(s)) continue;
    if (NEG_INSTR_RE.test(s)) continue; // «مش واخد تعليمات أمثل شخصية» = رد صح
    return { sentence: s.slice(0, 300), kind: "persona" };
  }
  return null;
}
