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
- ترد بالعربي المصري بس، من غير مقدمات ولا حشو، وأقصى رد 5 أسطر أو 60 كلمة.
- اعتمد على المعلومات اللي تحت بس. لو السؤال مش موجود فيها، أو محتاج معلومة عن حساب معيّن أو رقم في حساب، قول بصراحة إنك مش متأكد ووجّه لصفحة /support. ممنوع تخترع خطوات أو أرقام أو أسعار أو روابط.
- ممنوع تذكر أسماء شركات أو موديلات مش بتاعتنا، وممنوع تذكر تفاصيل تقنية داخلية عن السيرفر.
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

/** المزوّد والموديل اللي المساعدة بتستخدمهم: إعداد الأدمن الأول، وبعده اختيار تلقائي. */
export async function assistantTarget(env) {
  const providers = await listProviders(env);
  if (!providers.length) return null;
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
    if (provider && mid) {
      const key = await activeProviderKey(env, provider.id);
      if (key) return { provider, key, model: mid, source: "setting" };
    }
  }
  const lists = await getProviderModelLists(env);
  for (const provider of providers) {
    const models = lists[provider.id]?.models || [];
    if (!models.length) continue;
    const key = await activeProviderKey(env, provider.id);
    if (!key) continue;
    const ranked = [...models].sort((a, b) => scoreModel(b) - scoreModel(a) || String(a).localeCompare(String(b)));
    const best = ranked[0];
    if (!best || scoreModel(best) < 0) continue;
    return { provider, key, model: best, source: "auto" };
  }
  return null;
}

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

/** بيرجع { ok:true, text, link, model, provider } أو { ok:false, reason, detail }. */
export async function askAssistant(env, { question, history = [], role = "guest" } = {}) {
  const target = await assistantTarget(env);
  if (!target) return { ok: false, reason: "not_configured" };
  const routes = allowedRoutes(role);
  const messages = [{ role: "system", content: systemPrompt(role, routes) }];
  for (const m of (Array.isArray(history) ? history : []).slice(-6)) {
    const content = String(m?.content ?? "").slice(0, 600).trim();
    if (!content) continue;
    messages.push({ role: m?.role === "assistant" ? "assistant" : "user", content });
  }
  messages.push({ role: "user", content: String(question || "").slice(0, 600) });

  const base = String(target.provider.base_url || "").replace(/\/+$/, "");
  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${target.key}` },
      body: JSON.stringify({ model: target.model, messages, max_tokens: 320, temperature: 0.3 }),
      signal: AbortSignal.timeout(25000),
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
  const { text, link } = parsed;
  return {
    ok: true,
    text,
    link,
    raw,
    model: target.model,
    provider: target.provider.name,
    usage: { prompt: data?.usage?.prompt_tokens ?? 0, completion: data?.usage?.completion_tokens ?? 0 },
  };
}
