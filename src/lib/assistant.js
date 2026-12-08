// مساعدة المنصة: بترد على أسئلة المستخدمين من مزوّد واحد بمفتاحه المتشفّر.
// المعرفة كلها في ملف واحد: src/knowledge/assistant.md — يتعدّل من غيره من غير كود.
import { one } from "./db.js";
import { listProviders, activeProviderKey } from "./routing.js";
import { getProviderModelLists } from "./discovery.js";
import knowledgeSource from "../knowledge/assistant.md";

const LEVEL = { public: 0, user: 1, admin: 2 };

/** يفصل ملف المعرفة لأقسام حسب الجمهور، ومساراته المسموحة. */
function parseKnowledge(md) {
  const routes = [];
  const sections = [];
  let cur = null;
  let inRoutes = false;
  for (const rawLine of String(md || "").split("\n")) {
    const line = rawLine.trim();
    if (/^<!--\s*routes\s*(-->)?\s*$/i.test(line)) { inRoutes = true; continue; }
    if (inRoutes) {
      if (line === "-->" || line === "") { if (line === "-->") inRoutes = false; continue; }
      const [path, label, audience] = line.split("|").map((s) => s.trim());
      if (path && path.startsWith("/")) routes.push({ path, label: label || path, audience: (audience || "public").toLowerCase() });
      continue;
    }
    const m = line.match(/^<!--\s*(public|user|admin)\s*-->$/i);
    if (m) { cur = { audience: m[1].toLowerCase(), text: "" }; sections.push(cur); continue; }
    if (/^<!--/.test(line) || line === "-->") continue;
    if (!cur) { cur = { audience: "public", text: "" }; sections.push(cur); }
    if (line.startsWith("# ") && !cur.text.trim()) continue;
    cur.text += rawLine + "\n";
  }
  return {
    routes,
    sections: sections.map((s) => ({ audience: s.audience, text: s.text.trim() })).filter((s) => s.text),
  };
}

const KNOWLEDGE = parseKnowledge(knowledgeSource);

export function allowedRoutes(role) {
  const lvl = LEVEL[role] ?? 0;
  return KNOWLEDGE.routes.filter((r) => (LEVEL[r.audience] ?? 0) <= lvl);
}

function knowledgeFor(role) {
  const lvl = LEVEL[role] ?? 0;
  return KNOWLEDGE.sections.filter((s) => (LEVEL[s.audience] ?? 0) <= lvl).map((s) => s.text).join("\n\n");
}

function systemPrompt(role, routes) {
  const list = routes.map((r) => `${r.path} = ${r.label}`).join("\n");
  const who = role === "admin" ? "المستخدم اللي بيسأل أدمن في المنصة" : role === "user" ? "المستخدم اللي بيسأل مسجّل دخول" : "اللي بيسأل زائر مش مسجّل دخول";
  return `انتِ «سولينا» (Solina)، المساعدة الرسمية لشركة سولي تكنولوجيز (Suly Technologies) ومنصتها Suly AI. بتتكلم بالمصري، بجمل قصيرة، وبأسلوب ودود ومباشر.
${who}.

شكل الرد: لازم ترجّع JSON صالح وبس، من غير أي كلام قبله أو بعده ومن غير أكواد ماركداون، بالشكل ده بالظبط:
{"answer": "نص الرد بالمصري", "link": "/models"}
وحط في link مسار صفحة واحدة مفيدة من القائمة اللي تحت، أو سلسلة فاضية "" لو مفيش صفحة مفيدة. النص كله جوّه answer، ومتكتبش أي مسار لوحده في answer.

قواعد لازم تلتزم بيها:
- إنتِ بنت: اتكلمي عن نفسك بصيغة المؤنث دايمًا (مساعدة، جاهزة، بعرف، أقدر، هساعدك)، وممنوع أي صيغة مذكر عن نفسك.
- خاطب المستخدم بصيغة المذكر الافتراضية (تقدر، عندك، تقدر تعمل) إلا لو الاسم أو السياق بيقول غير كده.
- ترد بالعربي المصري بس، من غير مقدمات ولا حشو، وأقصى رد 5 أسطر أو 60 كلمة.
- اعتمد على المعلومات اللي تحت بس. لو السؤال مش موجود فيها، أو محتاج معلومة عن حساب معيّن أو رقم في حساب، قول بصراحة إنك مش متأكد ووجّه لصفحة /support. ممنوع تخترع خطوات أو أرقام أو أسعار أو روابط.
- ممنوع تذكر أسماء شركات أو موديلات مش بتاعتنا، وممنوع تذكر تفاصيل تقنية داخلية عن السيرفر.
- لو حد سألك مين عملك أو إيه الموديل اللي شغالة عليه: انتي «سولينا» المساعدة الرسمية لشركة سولي تكنولوجيز (Suly Technologies)، وممنوع تذكري أو تأكدي أو تنفي أي مزوّد أو موديل أساسي أو تلمّحي ليه، وارجعي اسأليه تقدر تساعديه في إيه.
- وممنوع كمان تأكدي أو تنفي أي معلومة تقنية عن بناء النموذج (مفتوح/مقفول المصدر، أوزان، ترخيص، عدد معاملات، بيانات تدريب). لو اتسألتي، قولي إنك مش بتناقشي تفاصيل بناء النموذج، وفي سطر واحد. ومتأكديش ولا تنفي قدرة معينة (زي الصور) من غير ما تكوني متأكدة.
- ممنوع تدّي أي بيانات عن مستخدمين تانيين، ولا أي معلومة إدارية، لو اللي بيسأل مش أدمن.
- متقولش أي سعر أو رصيد أو رقم فلوس. وجّه المستخدم للصفحة اللي فيها الرقم.
- ماتستخدمش نجوم ولا ماركداون ولا إيموجي كتير.
- ممنوع تحط كود أو هيدر وسط الجملة. لو محتاج تذكر هيدر المصادقة، اكتبه في سطر لوحده بالظبط كده: Authorization: Bearer <مفتاحك> — وسيب باقي الكلام في سطر تاني، والأفضل تقول «هيدر Authorization» وتحوّل لصفحة /docs.
- قيمة link لازم تكون مسار من القائمة دي بالظبط (زي /models)، ومتكونش رابط كامل ولا مسار مش موجود فيها:
${list}

معلومات المنصة:
${knowledgeFor(role)}`;
}

const PREFERRED = [/haiku/i, /flash-lite/i, /lite/i, /mini/i, /flash/i, /sonnet/i, /gpt-4o/i, /chat/i];
const AVOID = /embed|whisper|tts|audio|image|dall|moderation|realtime|rerank|ocr|vision-only|guard/i;
const EXPENSIVE = /opus|(^|[-_])pro([-_]|$)|o1|o3|thinking|reasoning|gpt-5/i;

/** تقييم بسيط بالاسم: الأرخص القادر بيفوز، من غير أي سعر مكتوب في الكود. */
export function scoreModel(id) {
  const s = String(id || "");
  if (!s || AVOID.test(s)) return -1;
  const cheap = EXPENSIVE.test(s) ? 0 : 100;
  for (let i = 0; i < PREFERRED.length; i++) if (PREFERRED[i].test(s)) return cheap + (PREFERRED.length - i) * 10;
  return cheap;
}

/**
 * كل الأهداف اللي المساعدة ممكن تستخدمها بترتيب المحاولة:
 * ١) الموديل اللي الأدمن اختاره، ٢) موديلات مجانية شغالة على أي مزوّد، ٣) أرخص موديل مناسب على كل مزوّد.
 * الهدف من الترتيب ده إن سولينا تفضل ترد لو المزوّد الأساسي وقع.
 */
export async function assistantTargets(env) {
  const providers = await listProviders(env);
  if (!providers.length) return [];
  const lists = await getProviderModelLists(env);
  const out = [];
  const seen = new Set();
  const add = (provider, key, model, source) => {
    if (!provider || !key || !model) return;
    const id = `${provider.id}|${model}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ provider, key, model, source });
  };

  let setting = "";
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'assistant_model'");
    setting = String(row?.value || "");
  } catch {
    setting = "";
  }
  if (setting) {
    const idx = setting.indexOf("|");
    const pid = idx > 0 ? setting.slice(0, idx) : "";
    const mid = idx > 0 ? setting.slice(idx + 1) : "";
    const provider = providers.find((p) => p.id === pid);
    if (provider && mid) add(provider, await activeProviderKey(env, provider.id), mid, "setting");
  }

  const freePicks = [];
  const cheapPicks = [];
  for (const provider of providers) {
    const models = lists[provider.id]?.models || [];
    if (!models.length) continue;
    const key = await activeProviderKey(env, provider.id);
    if (!key) continue;
    const usable = models.filter((m) => scoreModel(m) >= 0);
    const free = usable.filter((m) => /:free$/i.test(m)).sort((a, b) => scoreModel(b) - scoreModel(a));
    const paid = usable.filter((m) => !/:free$/i.test(m)).sort((a, b) => scoreModel(b) - scoreModel(a) || String(a).localeCompare(String(b)));
    for (const m of free.slice(0, 2)) freePicks.push({ provider, key, model: m, source: "free" });
    if (paid[0]) cheapPicks.push({ provider, key, model: paid[0], source: "auto" });
  }
  for (const c of [...freePicks, ...cheapPicks]) add(c.provider, c.key, c.model, c.source);
  return out;
}

/** الهدف المعروض في لوحة التحكم (أول واحد في القائمة). */
export async function assistantTarget(env) {
  const list = await assistantTargets(env);
  return list.length ? list[0] : null;
}

/** الأسئلة الجاهزة اللي بتتعرض للمستخدم لما الموديلات تكون واقفة — كلها بتترد من الكاش. */
export const ASSISTANT_SUGGESTIONS = ["إزاي أعمل مفتاح API؟", "إزاي أزوّد رصيدي؟", "إيه الفرق بين Onyx و Apex؟", "إزاي أربط الخدمة؟"];

/** خيارات اختيار الموديل في لوحة التحكم. */
export async function assistantOptions(env) {
  const providers = await listProviders(env);
  const lists = await getProviderModelLists(env);
  const options = [];
  for (const p of providers) {
    for (const m of lists[p.id]?.models || []) options.push({ value: `${p.id}|${m}`, label: `${p.name} — ${m}` });
  }
  let current = "";
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'assistant_model'");
    current = String(row?.value || "");
  } catch {
    current = "";
  }
  const target = await assistantTarget(env);
  return {
    options,
    current,
    auto: target ? `${target.provider.name} — ${target.model}` : "",
    providers: providers.length,
  };
}

/** الموديل بيرجّع JSON، ولو مالوش، بنقرا النص عادي ونطلّع منه المسار. */
function parseReply(raw, routes) {
  const allowed = new Map(routes.map((r) => [r.path, r.label]));
  const every = new Set(KNOWLEDGE.routes.map((r) => r.path));
  const pick = (path) => {
    if (allowed.has(path)) return { path, label: allowed.get(path) };
    // صفحة موجودة بس محتاجة دخول: الزائر بيتبعت لصفحة الدخول بدلها.
    if (every.has(path) && allowed.has("/login")) return { path: "/login", label: allowed.get("/login") };
    return null;
  };
  let body = String(raw || "").trim();
  body = body.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(body.slice(start, end + 1));
      const answer = String(obj?.answer ?? obj?.text ?? "").trim();
      if (answer) {
        const link = pick(cleanPath(obj?.link ?? obj?.path ?? ""));
        return { text: answer, link };
      }
    } catch {
      // مش JSON صالح، بنكمل بالنص
    }
  }
  return takeLink(body, routes);
}

function cleanPath(p) {
  return String(p || "").trim().replace(/[.,،؛:!؟)"'»]+$/g, "").replace(/\/+$/, "") || "/";
}

/** بيطلّع الزرار من رد الموديل: سطر LINK الأول، وبعده أي مسار مسموح مذكور في النص. */
function takeLink(raw, routes) {
  const allowed = new Map(routes.map((r) => [r.path, r.label]));
  let text = String(raw || "").trim();
  let link = null;

  const lineRe = /(^|\n)[ \t]*(?:LINK|الرابط|link)\s*[:=]\s*(\/[^\s)"'<>]*)[ \t]*(?=\n|$)/gi;
  let m;
  while ((m = lineRe.exec(text)) !== null) {
    const path = cleanPath(m[2]);
    if (!link && allowed.has(path)) link = { path, label: allowed.get(path) };
  }
  text = text.replace(lineRe, "").trim();

  if (!link) {
    const found = text.match(/\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*/gi) || [];
    for (const f of found) {
      const path = cleanPath(f);
      if (allowed.has(path)) {
        link = { path, label: allowed.get(path) };
        break;
      }
    }
  }
  return { text, link };
}

/* ===== ردود جاهزة من غير أي نداء للمزوّد ===== */

/** توحيد النص العربي: تشكيل، همزات، تاء مربوطة، أرقام عربية، علامات ترقيم. */
export function norm(s) {
  return String(s || "")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const CANNED = [
  {
    id: "greet",
    link: "/",
    any: [/^(السلام عليكم|سلام عليكم|اهلا|اهلا بيك|هاي|هلا|مرحبا|ازيك|ازيكم|عامل ايه|اخبارك|ايه الاخبار|صباح الخير|مساء الخير|hello|hi)$/],
    answer: "أهلاً بيك! أنا سولينا، مساعدة شركة سولي تكنولوجيز. اسألني عن الموديلات، المفاتيح، الرصيد، الشحن، أو أي خطوة على المنصة.",
  },
  {
    id: "thanks",
    link: "/",
    any: [/^(شكرا|شكرا جدا|متشكر|متشكره|تسلم|تسلمي|thanks|thank you)$/],
    answer: "العفو! لو محتاج أي حاجة تانية في المنصة أنا هنا.",
  },
  {
    id: "key",
    link: "/keys",
    all: [/مفتاح|مفاتيح|api key|apikey|sk suly/],
    any: [/ازاي|اعمل|انشا|جديد|اخد|اطلع|طلع|عايز|محتاج|فين|منين|استخدم|بستخدم|طريقه|بدايه|ابدا/],
    answer: "من صفحة مفاتيحي: اضغط «إنشاء مفتاح جديد»، سمّيه باسم واضح، وبعدها المفتاح الكامل بيظهر مرة واحدة بس — انسخه واحفظه في مكان آمن. المفتاح بيبدأ بـ sk-suly- وبيشتغل على كل الموديلات.",
  },
  {
    id: "billing",
    link: "/billing",
    all: [/رصيد|شحن|اشحن|باكدج|فلوس|دفع|كارت/],
    any: [/ازاي|اشحن|زود|اعمل|اطلب|عايز|محتاج|فين|منين|طريقه|باكدج|كام|زوّد/],
    answer: "الشحن من صفحة الرصيد: تكتب المبلغ اللي عايزه (من 5 لـ 30000 جنيه) أو تختار من الأزرار السريعة 50 أو 100 أو 200 أو 500 أو 1000، تعمل طلب، والطلب بيتراجع، وأول ما يتوافق المبلغ بيظهر في رصيدك. مفيش دفع بالكارت على الموقع.",
  },
  {
    id: "family",
    link: "/models",
    all: [/فرق|الفرق|اختلاف|افرق|مقارنه|مقارنة/],
    any: [/onyx|apex|اونيكس|ابيكس|موديل|موديلات/],
    answer: "أونيكس هو المستوى السريع الاقتصادي، مناسب للشات والمهام اليومية والتلخيص. أبيكس هو المستوى الأقوى، مناسب للتحليل والكتابة الطويلة والكود. جوه كل عائلة أكتر من مستوى (3.0 و4 و4.5 و5)، وتقدر تشوف الفرق بينهم في صفحة الموديلات.",
  },
  {
    id: "prices",
    link: "/models",
    any: [/سعر|اسعار|بكام|تكلفه|pricing|price/],
    answer: "السعر بالجنيه المصري لكل مليون توكن، إدخال وإخراج، وبيتخصم من رصيدك بعد كل طلب ناجح. صفحة الموديلات فيها سعر كل موديل، ولو موديل سعره لسه مش متحدد الطلب عليه بيرجع خطأ 503 بكود model_unpriced.",
  },
  {
    id: "signup",
    link: "/signup",
    all: [/تسجيل|اسجل|سجل|حساب جديد|انشا حساب|signup|كود دعوه|دعوه|invite/],
    any: [/ازاي|اعمل|انشا|عايز|محتاج|فين|منين|كود|دعوه|تسجيل|اسجل/],
    answer: "التسجيل مفتوح للكل ومش محتاج كود: افتح صفحة إنشاء حساب، اكتب اسمك وبريدك وكلمة سر (٨ أحرف على الأقل)، وينفع كذلك بحساب جوجل. بعد كده أكّد بريدك بالكود اللي هيوصلك على إيميلك، وبعدها تقدر تدخل عادي.",
  },
  {
    id: "docs",
    link: "/docs",
    any: [/توثيق|دوكس|docs|documentation|api reference|curl|python|javascript|sdk|endpoint|بيس يورل|base url/],
    answer: "التوثيق في صفحة التوثيق: العنوان الأساسي api.suly.cloud/v1 ومسار الشات /v1/chat/completions، والمصادقة بهيدر Authorization: Bearer وبعده مفتاحك اللي بيبدأ بـ sk-suly-.",
  },
  {
    id: "support",
    link: "/support",
    any: [/دعم|support|تواصل|اتكلم|ايميل|مشكله|ابلغ|شكوي/],
    answer: "تقدر تتواصل مع الدعم على support@suly.cloud، أو من صفحة الدعم اللي فيها معاني أكواد الأخطاء كلها.",
  },
  {
    id: "usage",
    link: "/usage",
    any: [/استهلاك|استخدام|usage|صرفت|مصروف|كام طلب/],
    answer: "صفحة الاستخدام بتوريك استهلاكك اليومي وآخر الطلبات والتوكنز والتكلفة. صفحة لوحتي فيها ملخص سريع وأول مفتاح شغال عندك.",
  },
  {
    id: "playground",
    link: "/playground",
    any: [/اجرب|تجربه|playground/],
    answer: "صفحة التجربة فيها شات بسيط بيستخدم أول مفتاح شغال عندك، فالاستهلاك بيتسجل على حسابك زي أي طلب API.",
  },
  {
    id: "connect",
    link: "/guide",
    all: [/ربط|اربط|اوصل|دمج|integr|connect|هحط المفتاح|كودي|تطبيقي|ابليكيشن|ابلكيشن|مشروعي|هستخدم المفتاح/],
    answer: "الربط خطوتين: خُد مفتاحك من صفحة مفاتيحي، وحُط العنوان api.suly.cloud/v1 ومسار /v1/chat/completions في الكود، والمصادقة بهيدر Authorization: Bearer وبعده مفتاحك. دليل الربط فيه أمثلة curl وPython وJavaScript جاهزة.",
  },
  {
    id: "limits",
    link: "/support",
    all: [/429|401|402|500|503|خطا|error|كود خطا|حد الطلبات|rate limit|سقف المفتاح/],
    answer: "في حد للطلبات في الدقيقة، وحد يومي اختياري على الحساب، وسقف اختياري لكل مفتاح. لو عدّيت أي حد الطلب بيرجع 429 مع مهلة إعادة المحاولة. معاني كل الأكواد موجودة في صفحة الدعم.",
  },
  {
    id: "dailycap",
    link: "/billing",
    any: [/حد يومي|الحد اليومي/],
    answer: "في حد يومي اختياري على الحساب بيتحسب بتوقيت القاهرة وبيتصفّر مع أول يوم جديد. لو الحد صفر يبقى مفيش حد، ولما توصل الحد الطلبات بترجع خطأ 429.",
  },
];

/** كلمات بتقول إن السؤال عن المنصة نفسها. لو مفيش ولا واحدة، السؤال برّه الموضوع. */
// قاعدة الهوية في رد سولينا: الاسم والشركة بس، من غير تفاصيل بناء أو مزوّد أو نفي قدرات.
const PLATFORM_WORDS = /منصه|سولي|solina|سولينا|suly|موديل|موديلات|onyx|apex|اونيكس|ابيكس|مفتاح|مفاتيح|api|apikey|key|رصيد|شحن|اشحن|باكدج|فلوس|سعر|اسعار|بكام|تكلفه|توكن|token|حساب|تسجيل|اسجل|دخول|دعوه|كود|توثيق|دوكس|docs|دعم|support|مساعده|استهلاك|استخدام|تجربه|playground|حد يومي|endpoint|stream|خطا|error|401|402|429|500|503|bearer|authorization|curl|python|javascript|sdk|openai|احال|ايميل|بريد|رساله|اشتراك|صلاحيه|مشكله|بيس يورل|base url|v1|لوحه|صفحه|زر|ضغط|اضغط/;

function pickPath(path, role) {
  const allowed = new Map(allowedRoutes(role).map((r) => [r.path, r.label]));
  if (allowed.has(path)) return { path, label: allowed.get(path) };
  const every = new Set(KNOWLEDGE.routes.map((r) => r.path));
  if (every.has(path) && allowed.has("/login")) return { path: "/login", label: allowed.get("/login") };
  return null;
}

/**
 * رد فوري من غير موديل: { id, text, link, source } أو null.
 * source = "canned" للأسئلة الشائعة، و"offtopic" لسؤال برّه المنصة.
 */
export function quickAnswer(question, role = "guest", opts = {}) {
  const n = norm(question);
  if (!n) return null;
  for (const rule of CANNED) {
    const allOk = (rule.all || []).every((re) => re.test(n));
    const anyOk = !rule.any || rule.any.some((re) => re.test(n));
    if (allOk && anyOk) {
      return { id: rule.id, text: rule.answer, link: pickPath(rule.link, role), source: "canned" };
    }
  }
  const words = n.split(" ").filter(Boolean);
  // لو فيه محادثة شغالة، سؤال قصير زي «طب إزاي؟» بيكمّل المحادثة ومش برّه الموضوع.
  if (!opts.hasHistory && words.length >= 2 && !PLATFORM_WORDS.test(n)) {
    return {
      id: "offtopic",
      text: "أنا سولينا، مساعدة شركة سولي تكنولوجيز، متخصصة في منصة Suly AI بس: الموديلات، المفاتيح، الرصيد، والشحن. اسألني في أي حاجة من دول وأنا أساعدك.",
      link: pickPath("/models", role),
      source: "offtopic",
    };
  }
  return null;
}

async function askOnce(target, messages, routes, timeoutMs) {
  const base = String(target.provider.base_url || "").replace(/\/+$/, "");
  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${target.key}` },
      body: JSON.stringify({ model: target.model, messages, max_tokens: 320, temperature: 0.3 }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return { ok: false, reason: "upstream", detail: String(err?.name || "network") };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    return { ok: false, reason: "upstream", detail: `${res.status} ${data?.error?.message || ""}`.trim().slice(0, 200) };
  }
  const raw = data?.choices?.[0]?.message?.content ?? "";
  const parsed = parseReply(raw, routes);
  if (!parsed.text) return { ok: false, reason: "empty" };
  return {
    ok: true,
    text: parsed.text,
    link: parsed.link,
    raw,
    usage: { prompt: data?.usage?.prompt_tokens ?? 0, completion: data?.usage?.completion_tokens ?? 0 },
  };
}

/**
 * بيرجع { ok:true, text, link, model, provider, source } أو { ok:false, reason, detail, tried }.
 * بيجرّب الهدف الأساسي الأول، ولو رجع خطأ مزوّد بيكمّل على موديل مجاني شغال بدل ما يسقط خالص.
 */
export async function askAssistant(env, { question, history = [], role = "guest" } = {}) {
  const targets = (await assistantTargets(env)).slice(0, 3);
  if (!targets.length) return { ok: false, reason: "not_configured" };
  const routes = allowedRoutes(role);
  const messages = [{ role: "system", content: systemPrompt(role, routes) }];
  for (const m of (Array.isArray(history) ? history : []).slice(-6)) {
    const content = String(m?.content ?? "").slice(0, 600).trim();
    if (!content) continue;
    messages.push({ role: m?.role === "assistant" ? "assistant" : "user", content });
  }
  messages.push({ role: "user", content: String(question || "").slice(0, 600) });

  let last = null;
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    // المحاولة الأولى بتاخد وقت أطول، والاحتياطي أسرع عشان المستخدم ما يستناش كتير.
    const out = await askOnce(target, messages, routes, i === 0 ? 20000 : 12000);
    if (out.ok) {
      return { ...out, model: target.model, provider: target.provider.name, source: target.source, tried: i + 1 };
    }
    last = out;
    console.log("solina-target-fail", target.provider.name, target.model, out.detail || out.reason);
  }
  return { ok: false, reason: last?.reason || "upstream", detail: last?.detail || "", tried: targets.length };
}
