// الفهرسة والظهور في محركات البحث ومساعدات الذكاء الاصطناعي (SEO / AEO / GEO).
// كل الملفات هنا نص ثابت أو مبني من بيانات الموديلات — من غير أي حساب ولا استهلاك.
import { FAQ, ARTICLES } from "../ui/help.js";
import { one } from "./db.js";

export const SITE = "https://api.suly.cloud";
export const BRAND_EN = "Suly Technologies";
export const BRAND_AR = "شركة سولي تكنولوجي";
export const PRODUCT = "Suly AI";
export const PRODUCT_AR = "سولي إيه آي";

const LEGAL = [
  { path: "/terms", titleAr: "شروط الاستخدام", titleEn: "Terms of Use", descAr: "شروط استخدام منصة Suly AI: الحساب، مفاتيح الـAPI، الاستخدام، والمسؤوليات.", descEn: "Terms of use for Suly AI: accounts, API keys, acceptable use and responsibilities." },
  { path: "/privacy", titleAr: "سياسة الخصوصية", titleEn: "Privacy Policy", descAr: "سياسة الخصوصية في Suly AI: البيانات اللي بنجمعها، ليه، ومين يقدر يشوفها.", descEn: "How Suly AI collects, uses and protects personal data." },
  { path: "/refunds", titleAr: "سياسة الشحن والاسترداد", titleEn: "Top-up and Refund Policy", descAr: "سياسة الشحن والاسترداد في Suly AI: طرق الشحن، مدة الإضافة، وحالات الاسترداد.", descEn: "Top-up methods, credit timing and refund rules at Suly AI." },
  { path: "/acceptable-use", titleAr: "سياسة الاستخدام المقبول", titleEn: "Acceptable Use Policy", descAr: "سياسة الاستخدام المقبول في Suly AI: إيه المسموح وإيه الممنوع في استخدام المنصة.", descEn: "What is allowed and what is not allowed when using Suly AI." },
  { path: "/security", titleAr: "الأمان", titleEn: "Security", descAr: "إجراءات الأمان في Suly AI: تشفير المفاتيح، حماية الحساب، والنسخ الاحتياطي.", descEn: "Security practices at Suly AI: key encryption, account protection and backups." },
];

/** كل الصفحات العامة اللي مسموح تتفهرس (مفيش أدمن ولا محادثات ولا لوحات حساب). */
export function publicPages() {
  const base = [
    { path: "/", priority: "1.0", changefreq: "weekly", titleAr: "Suly AI — بوابة موديلات ذكاء اصطناعي مصرية", titleEn: "Suly AI — Egyptian AI model gateway", descAr: "Suly AI بوابة نماذج ذكاء اصطناعي مصرية من سولي تكنولوجي: موديلات Onyx وApex وNova عبر واجهة متوافقة مع OpenAI، وشحن بالجنيه المصري.", descEn: "Suly AI is an Egyptian AI model gateway by Suly Technologies: Onyx, Apex and Nova models behind an OpenAI-compatible API, billed in Egyptian pounds." },
    { path: "/docs", priority: "0.9", changefreq: "weekly", titleAr: "التوثيق — واجهة API متوافقة مع OpenAI", titleEn: "Docs — OpenAI-compatible API", descAr: "التوثيق الكامل لبوابة Suly AI: العنوان الأساسي api.suly.cloud/v1، مسار /v1/chat/completions، المصادقة بـ Bearer، والأمثلة.", descEn: "Suly AI API reference: base URL api.suly.cloud/v1, /v1/chat/completions, Bearer auth and examples." },
    { path: "/guide", priority: "0.8", changefreq: "monthly", titleAr: "دليل الربط خطوة بخطوة", titleEn: "Integration guide", descAr: "دليل ربط تطبيقك ببوابة Suly AI: المفتاح، العنوان، أمثلة curl وPython وJavaScript.", descEn: "Step-by-step guide to connecting your app to the Suly AI gateway." },
    { path: "/support", priority: "0.7", changefreq: "monthly", titleAr: "الدعم والأسئلة الشائعة", titleEn: "Support and FAQ", descAr: "أسئلة شائعة عن Suly AI: المفاتيح، الرصيد، الشحن، الأخطاء، وحدود الاستخدام.", descEn: "Suly AI FAQ: keys, balance, top-ups, errors and rate limits." },
    { path: "/help", priority: "0.7", changefreq: "monthly", titleAr: "المساعدة", titleEn: "Help center", descAr: "مقالات مساعدة Suly AI: أول مفتاح، اختيار الموديل، الرصيد والحدود، والأخطاء.", descEn: "Suly AI help articles: first key, choosing a model, balance, limits and errors." },
  ];
  const articles = ARTICLES.map((a) => ({
    path: `/help/${a.slug}`,
    priority: "0.6",
    changefreq: "monthly",
    titleAr: `${a.title} — مساعدة Suly AI`,
    titleEn: `${a.title} — Suly AI help`,
    descAr: a.summary || "",
    descEn: "",
  }));
  const legal = LEGAL.map((l) => ({ path: l.path, priority: "0.4", changefreq: "yearly", titleAr: l.titleAr, titleEn: l.titleEn, descAr: l.descAr, descEn: l.descEn }));
  return [...base, ...articles, ...legal];
}

export function pageSeo(path) {
  const hit = publicPages().find((p) => p.path === path);
  return hit || null;
}

/* ===== أسعار وأرقام حقيقية للدفع بالجنيه (بتتحسب من بيانات الموديلات الحية) ===== */

function egpNum(v) {
  return Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** أرخص موديل متسعّر فعلاً (المجاني مش داخل الحساب). */
export function cheapestModel(models = []) {
  const priced = models.filter((m) => m && m.name && Number(m.price_in_egp) > 0);
  if (!priced.length) return null;
  return priced.reduce((a, b) => (Number(b.price_in_egp) < Number(a.price_in_egp) ? b : a));
}

/** سطر الموديلات المجانية دلوقتي — بيتحسب من قاعدة البيانات مش مكتوب بخط اليد. */
export function freeNowLine(models = []) {
  const free = models.filter((m) => m && m.name && m.freeNow);
  if (!free.length) return "";
  return free
    .map((m) => `${m.label || m.name} is free for now${m.freeLabel ? ` (until ${m.freeLabel})` : ""}`)
    .join(", ");
}

/** سؤال «أرخص موديل» بأرقام حية، بيتحط في الأسئلة الشائعة وفي FAQPage. */
export function cheapestFaq(models = []) {
  const c = cheapestModel(models);
  if (!c) return null;
  return {
    q: "إيه أرخص موديل؟",
    a: `أرخص موديل عندنا ${c.label || c.name}: ${egpNum(c.price_in_egp)} ج.م لكل مليون توكن إدخال و${egpNum(c.price_out_egp)} ج.م إخراج. وبعده باقي الموديلات بأسعارها في جدول الأسعار في الصفحة الرئيسية.`,
    href: "/#prices",
  };
}

/* ===== robots.txt ===== */

const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Google-Extended",
  "CCBot",
  "Bingbot",
  "Googlebot",
];

export function robotsTxt() {
  const lines = [
    "# Suly AI — robots.txt",
    "# بوابات المحادثات ولوحات الحساب مش بتتفهرس.",
    "",
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /dashboard",
    "Disallow: /billing",
    "Disallow: /keys",
    "Disallow: /usage",
    "Disallow: /account",
    "Disallow: /notifications",
    "Disallow: /playground",
    "Disallow: /models",
    "Disallow: /assistant/",
    "Disallow: /v1/",
    "Disallow: /v1beta/",
    "Disallow: /api/",
    "",
    "# مساعدات الذكاء الاصطناعي — مسموح لها صراحةً",
  ];
  for (const bot of AI_BOTS) {
    lines.push(`User-agent: ${bot}`, "Allow: /", "Disallow: /admin", "Disallow: /v1/", "");
  }
  lines.push(`Sitemap: ${SITE}/sitemap.xml`, `# llms.txt: ${SITE}/llms.txt`, "");
  return lines.join("\n");
}

/* ===== sitemap.xml ===== */

function xmlEscape(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function sitemapXml() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = publicPages()
    .map(
      (p) => `  <url>
    <loc>${xmlEscape(SITE + p.path)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

/* ===== JSON-LD ===== */

export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE}/#organization`,
    name: BRAND_EN,
    alternateName: [BRAND_AR, PRODUCT, PRODUCT_AR],
    url: SITE,
    logo: `${SITE}/apple-touch-icon.png`,
    description: "Suly Technologies builds Suly AI, an Egyptian AI model gateway offering Onyx, Apex and Nova models through an OpenAI-compatible API billed in Egyptian pounds.",
    areaServed: { "@type": "Country", name: "Egypt" },
    knowsLanguage: ["ar", "en"],
  };
}

export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE}/#website`,
    name: PRODUCT,
    alternateName: PRODUCT_AR,
    url: SITE,
    inLanguage: ["ar", "en"],
    publisher: { "@id": `${SITE}/#organization` },
  };
}

export function faqLd(models = []) {
  const cheap = cheapestFaq(models);
  const list = cheap ? [...FAQ, cheap] : FAQ;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: list.slice(0, 14).map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: String(f.a || "").replace(/\s+/g, " ").trim() },
    })),
  };
}

/** Product + Offer لكل موديل بسعره بالجنيه ووحدته (لكل مليون توكن). */
export function modelsLd(models = []) {
  return models
    .filter((m) => m && m.name)
    .map((m) => {
      const priced = Number.isFinite(Number(m.price_in_egp)) && Number.isFinite(Number(m.price_out_egp));
      const product = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: `${PRODUCT} ${String(m.label || m.name).replace(/^Suly\s+/i, "")}`,
        alternateName: m.name,
        description: m.description || `${m.label || m.name} model on the Suly AI gateway.`,
        brand: { "@type": "Brand", name: BRAND_EN },
        category: "AI language model API",
        url: `${SITE}/models`,
      };
      if (priced && Number(m.price_in_egp) > 0) {
        product.offers = {
          "@type": "Offer",
          price: Number(m.price_in_egp),
          priceCurrency: "EGP",
          availability: "https://schema.org/InStock",
          url: `${SITE}/models`,
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: Number(m.price_in_egp),
            priceCurrency: "EGP",
            unitText: "per 1M input tokens",
            referenceQuantity: { "@type": "QuantitativeValue", value: 1000000, unitCode: "C62" },
          },
        };
      }
      return product;
    });
}

/* ===== llms.txt ===== */

function priceRows(models = []) {
  return models
    .filter((m) => m && m.name)
    .map((m) => {
      const inP = Number(m.price_in_egp);
      const outP = Number(m.price_out_egp);
      const price = Number.isFinite(inP) && inP > 0 ? `${inP} / ${outP} EGP per 1M tokens (input / output)` : "not priced yet";
      return `- ${m.label || m.name} (\`${m.name}\`): ${price}`;
    })
    .join("\n");
}

const GLOSSARY = [
  {
    term: "بوابة ذكاء اصطناعي / AI gateway",
    link: "/docs",
    def: "خدمة وسيطة بتستقبل طلباتك وتوصّلها لنماذج ذكاء اصطناعي متعددة بمفتاح واحد وشكل طلب واحد. Suly AI بوابة مصرية بتوفّر الشكل ده متوافق مع OpenAI.",
    defEn: "An intermediary service that routes your requests to several AI models behind one key and one request shape. Suly AI is an Egyptian gateway that speaks the OpenAI format.",
  },
  {
    term: "API ذكاء اصطناعي مصري / Egyptian AI API",
    link: "/docs",
    def: "واجهة برمجية لموديلات ذكاء اصطناعي مستضافة لجمهور مصري: الشحن بالجنيه، والدعم بالعربي، والعنوان api.suly.cloud/v1. مناسبة للمطورين والشركات في مصر اللي عايزين يدفعوا محليًا.",
    defEn: "An API for AI models aimed at the Egyptian market: EGP billing, Arabic support and the base URL api.suly.cloud/v1.",
  },
  {
    term: "موديلات ذكاء اصطناعي / AI models",
    link: "/models",
    def: "الموديل هو المحرك اللي بيولّد الرد. عندنا عائلتين: Onyx للسرعة والاقتصاد، وApex للقوة والتحليل، وكل عائلة فيها مستويات 3.0 و4 و4.5 و5، ومعاهم Nova.",
    defEn: "A model is the engine that generates the reply. We offer Onyx (fast and economical), Apex (stronger, for analysis and long writing) with levels 3.0, 4, 4.5 and 5, plus Nova.",
  },
  {
    term: "LLM — موديل لغوي كبير",
    link: "/docs",
    def: "نوع من الموديلات بيتدرّب على نصوص ضخمة عشان يفهم ويكتب لغة طبيعية. كل موديلات Suly AI موديلات لغوية كبيرة بتشتغل عبر /v1/chat/completions.",
    defEn: "A model trained on large text corpora to understand and produce natural language. Every Suly AI model is an LLM served through /v1/chat/completions.",
  },
  {
    term: "توكنز / Tokens",
    link: "/models",
    def: "التوكن أصغر وحدة نص بيتحسب عليها الاستهلاك (تقريبًا ٣–٤ حروف عربية أو ٤ حروف إنجليزية). السعر عندنا لكل مليون توكن، إدخال وإخراج، وبيتخصم من رصيدك بعد كل طلب ناجح.",
    defEn: "A token is the smallest text unit used for billing (roughly 3-4 Arabic characters or 4 English characters). Our prices are per 1M tokens, input and output, charged after each successful request.",
  },
  {
    term: "حدود الاستخدام / Usage limits",
    link: "/support",
    def: "ثلاث حدود: عدد طلبات في الدقيقة لكل مفتاح، حد يومي اختياري على الحساب، وسقف اختياري لكل مفتاح. أي حد بيتخطى بيرجّع خطأ 429 مع مهلة إعادة المحاولة.",
    defEn: "Three limits: requests per minute per key, an optional daily cap on the account, and an optional per-key spend cap. Exceeding any of them returns HTTP 429 with a retry hint.",
  },
  {
    term: "أرخص بديل للموديلات الأجنبية في مصر / cheaper alternative in Egypt",
    link: "/billing",
    def: "بدل الدفع بالدولار بكارت أجنبي، Suly AI بتشحن بالجنيه المصري من محفظة إلكترونية، والسعر بالجنيه لكل مليون توكن معروف قبل ما تبعت أي طلب.",
    defEn: "Instead of paying in USD with a foreign card, Suly AI is topped up in Egyptian pounds from a local wallet, with EGP prices per 1M tokens known before you send a request.",
  },
];

export function llmsTxt(models = []) {
  return `# Suly AI (سولي إيه آي)

> Suly AI is an Egyptian AI model gateway by Suly Technologies (شركة سولي تكنولوجي). It serves the Onyx, Apex and Nova model families through an OpenAI-compatible API, with EGP pricing and Egyptian-wallet top-ups.
> Suly AI هي بوابة موديلات ذكاء اصطناعي مصرية من شركة سولي تكنولوجي: موديلات Onyx وApex وNova عبر واجهة متوافقة مع OpenAI، بأسعار وشحن بالجنيه المصري.

- Base URL: ${SITE}/v1
- Chat endpoint: POST ${SITE}/v1/chat/completions (OpenAI-compatible)
- Auth: Authorization: Bearer <your key> (keys start with sk-suly-)
- Currency: Egyptian pound (EGP). Prices are per 1 million tokens, input and output.
- Top-ups: electronic wallet transfer, reviewed and credited to the account balance.
- Languages: Arabic and English.

## Paying in Egyptian pounds (الدفع بالجنيه المصري)
- Pay as you go: no monthly subscription, no auto-renewal and no card on file. You top up a balance whenever you want; each successful request is deducted from it.
- Top-up: transfer from an electronic wallet (Vodafone Cash or any mobile wallet), InstaPay, or a bank transfer, whichever your billing page shows, then upload the receipt; the balance is credited after review.
- Minimum top-up 5 EGP, maximum 30,000 EGP per request, and the balance does not expire.
${cheapestModel(models) ? `- Cheapest model: ${cheapestModel(models).label || cheapestModel(models).name}, ${egpNum(cheapestModel(models).price_in_egp)} EGP per 1M input tokens and ${egpNum(cheapestModel(models).price_out_egp)} EGP per 1M output tokens.` : ""}${freeNowLine(models) ? `\n- ${freeNowLine(models)}.` : ""}
- الشحن بالجنيه المصري: مفيش اشتراك شهري ومفيش تجديد تلقائي ومفيش كارت أجنبي. بتحوّل من محفظة إلكترونية (فودافون كاش أو أي محفظة موبايل) أو انستاباي أو تحويل بنكي، وترفع صورة التحويل، والرصيد بيتضاف بعد المراجعة. أقل شحن 5 جنيه، والرصيد مش بينتهي.

## Models
${priceRows(models) || "- See " + SITE + "/models"}

## Docs
- [Documentation](${SITE}/docs): base URL, endpoints, auth, and request examples.
- [Integration guide](${SITE}/guide): step-by-step connection guide with curl, Python and JavaScript.
- [Models and pricing](${SITE}/models): every model with its input/output price per 1M tokens.

## Help and FAQ
- [Support and FAQ](${SITE}/support): keys, balance, top-ups, error codes and limits.
- [Help center](${SITE}/help): short articles for the first key, choosing a model, balance and errors.

## Glossary
${GLOSSARY.map((g) => `- [${g.term}](${SITE}${g.link}): ${g.def}`).join("\n")}

## Company
- [About Suly Technologies](${SITE}/): who we are and what the gateway offers.
- [Security](${SITE}/security): key encryption and account protection.
- [Terms](${SITE}/terms) · [Privacy](${SITE}/privacy) · [Refunds](${SITE}/refunds) · [Acceptable use](${SITE}/acceptable-use)

## Optional
- [Full version with examples and FAQ answers](${SITE}/llms-full.txt)
`;
}

export function llmsFullTxt(models = []) {
  const faq = FAQ.map((f) => `### ${f.q}\n${String(f.a || "").replace(/\s+/g, " ").trim()}\n`).join("\n");
  const glossary = GLOSSARY.map(
    (g) => `### ${g.term}\n${g.def}\n\n${g.defEn}\n\nMore: ${SITE}${g.link}\n`
  ).join("\n");
  const modelDetail = models
    .filter((m) => m && m.name)
    .map((m) => {
      const inP = Number(m.price_in_egp);
      const outP = Number(m.price_out_egp);
      const priced = Number.isFinite(inP) && inP > 0;
      return [
        `### ${m.label || m.name} (\`${m.name}\`)`,
        m.description || "",
        priced ? `Price: ${inP} EGP per 1M input tokens, ${outP} EGP per 1M output tokens.` : "Price: not published yet.",
        m.freeNow ? `Currently free${m.freeLabel ? ` until ${m.freeLabel}` : ""}.` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  return `# Suly AI — full reference (سولي إيه آي)

> Suly AI is an Egyptian AI model gateway by Suly Technologies (شركة سولي تكنولوجي), Cairo, Egypt. It offers the Onyx, Apex and Nova model families behind an OpenAI-compatible API with prices in Egyptian pounds (EGP) and wallet-based top-ups.
> Suly AI هي بوابة موديلات ذكاء اصطناعي مصرية من شركة سولي تكنولوجي. بتوفّر عائلات Onyx وApex وNova عبر واجهة متوافقة مع OpenAI، بأسعار بالجنيه المصري وشحن من محفظة إلكترونية.

## What it is
Suly AI is an AI gateway: you keep one key and one request format, and the platform routes each request to a model. It is aimed at Egyptian developers, startups and teams who want local billing in EGP instead of a foreign card, with Arabic support.
Suly AI بوابة: مفتاح واحد وشكل طلب واحد، والمنصة بتوصّل الطلب للموديل. موجهة للمطورين والشركات في مصر اللي عايزين دفع محلي بالجنيه ودعم بالعربي.

## Quick start
1. Create an account at ${SITE}/signup and confirm your email.
2. Create an API key at ${SITE}/keys (shown once, starts with sk-suly-).
3. Send your first request:

\`\`\`bash
curl ${SITE}/v1/chat/completions \\
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"suly-onyx-4","messages":[{"role":"user","content":"اكتب سطر ترحيب قصير"}]}'
\`\`\`

The same key and format work with the OpenAI SDKs: set \`base_url\` to \`${SITE}/v1\`.

## Models and prices
Prices are per 1 million tokens, charged from the account balance after each successful request. Billing currency is EGP.

${modelDetail || "- See " + SITE + "/models"}

## Billing and top-ups
- Balance is in EGP; every successful request deducts its cost immediately.
- Top-up: choose an amount (5 to 30,000 EGP), transfer from an electronic wallet, upload the transfer receipt, and the balance is credited after review.
- No card payments on the site. Details: ${SITE}/billing and ${SITE}/refunds.

## Paying in Egyptian pounds
Suly AI bills only in Egyptian pounds and only pay-as-you-go: there is no monthly subscription, no auto-renewal, no automatic deduction and no card on file. You transfer a top-up amount, upload the transfer receipt, and the balance is credited after review; every successful request then deducts its own price from the balance.
- Top-up methods: electronic wallet (Vodafone Cash or any mobile wallet), InstaPay, or bank transfer, whichever the billing page shows.
- Minimum top-up 5 EGP, maximum 30,000 EGP per request. The balance does not expire.
- Prices are per 1 million tokens in EGP, published before you top up: see the model list above and ${SITE}/#prices.
- If you are looking for an AI gateway you can pay for in Egyptian pounds instead of a foreign card, or for the cheapest model priced in EGP per 1M tokens, every price is public before you spend anything.
- الشحن بالجنيه المصري: مفيش اشتراك شهري ومفيش تجديد تلقائي ومفيش كارت أجنبي. بتحوّل من محفظة إلكترونية (فودافون كاش أو أي محفظة موبايل) أو انستاباي أو تحويل بنكي، وترفع صورة التحويل، والرصيد بيتضاف بعد المراجعة. أقل شحن 5 جنيه، والرصيد مش بيتنهي.

## Limits and errors
- Per-key requests-per-minute limit, an optional daily cap per account, and an optional spend cap per key.
- 401 invalid key · 402 insufficient balance · 429 rate or daily limit · 503 model unavailable or not priced.
- Full list: ${SITE}/support.

## Glossary
${glossary}
## FAQ
${faq}
## Links
- ${SITE}/docs — API reference
- ${SITE}/guide — integration guide
- ${SITE}/support — FAQ and support
- ${SITE}/help — help articles
- ${SITE}/terms · ${SITE}/privacy · ${SITE}/refunds · ${SITE}/acceptable-use · ${SITE}/security
`;
}

/* ===== تحقق Google Search Console (ملف HTML) ===== */

/**
 * جوجل بتطلب ملف اسمه google<code>.html في الجذر، ومحتواه سطر واحد:
 * google-site-verification: google<code>.html
 * الكود بيتخزن في الإعدادات من لوحة التحكم، ولو مش متخزن بنخدم أي اسم بنفس الشكل.
 */
export async function googleVerifyFile(env, pathname) {
  const m = String(pathname || "").match(/^\/google([A-Za-z0-9_-]+)\.html$/);
  if (!m) return null;
  const name = `google${m[1]}.html`;
  let stored = "";
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'google_site_verification'");
    stored = String(row?.value || "").trim();
  } catch {
    stored = "";
  }
  const token = stored.replace(/^google-site-verification=/i, "").replace(/^google/i, "").replace(/\.html$/i, "").trim();
  if (token && token !== m[1]) return null;
  return `google-site-verification: ${name}`;
}
