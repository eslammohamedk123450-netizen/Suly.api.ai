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
    "(الموديل ده|هذا الموديل|الموديل اللي بترد|الموديل اللي بتكلم|نموذجك|نموذجي)",
    "\\b(i am|i'm|i’m|my name is|this model|the model you(’re|'re| are) (talking|speaking) to)\\b",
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

export function identityAnswer(modelName, lang) {
  if (lang === "en") {
    return `I'm the Suly assistant, built by Suly Technologies, running on the ${modelName} model. How can I help?`;
  }
  return `أنا مساعد سولي من تطوير شركة سولي تكنولوجي، وبشتغل على موديل ${modelName}. تحب أساعدك في إيه؟`;
}

/** نسخة أشد من رسايل الطلب: نفس الهوية + تعليمات إن الرد اللي فات خالف القاعدة. */
export function withStricterIdentity(messages, modelName) {
  const list = (Array.isArray(messages) ? messages : []).map((m) => ({ ...m }));
  const extra = `ردك السابق خالف قاعدة الهوية: ذكرت أو لمّحت لشركة أو موديل تاني. أعد الإجابة من غير أي ذكر أو تلميح لأي مزوّد أو موديل أساسي. أنت مساعد سولي من تطوير شركة سولي تكنولوجي وبشتغل على موديل ${modelName}، ولو السؤال عن المزوّد ارفض بلطف في سطر واحد وارجع تساعد.`;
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
