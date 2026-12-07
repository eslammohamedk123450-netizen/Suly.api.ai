// محوّلات المزوّدين. البوابة بتتكلم OpenAI-compatible من برّه، والمزوّد بيتحدد من الإعداد.
// كل باراميترز OpenAI الاختيارية بتتمرر للمزوّد زي ما هي، ولو المزوّد رفض واحدة بنشيلها ونعيد المحاولة
// من غير ما نفشّل الطلب كله.

function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || "").length / 4));
}

/** الباراميترز اللي بنمررها للمزوّد لو العميل بعتها. */
export const PASSTHROUGH = [
  "temperature",
  "top_p",
  "max_tokens",
  "max_completion_tokens",
  "stop",
  "seed",
  "presence_penalty",
  "frequency_penalty",
  "tools",
  "tool_choice",
  "parallel_tool_calls",
  "response_format",
  "logit_bias",
  "user",
  "stream",
  "stream_options",
];

export function buildUpstreamPayload(upstreamModel, messages, opts = {}) {
  const payload = { model: upstreamModel, messages };
  for (const k of PASSTHROUGH) {
    const v = opts[k];
    if (v !== undefined && v !== null) payload[k] = v;
  }
  // stream_options مالوش معنى من غير stream، وممكن بعض المزوّدين يرفضوه.
  if (payload.stream !== true) delete payload.stream_options;
  else if (payload.stream_options === undefined) payload.stream_options = { include_usage: true };
  return payload;
}

function contentToText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  return String(content ?? "");
}

function messagesToGemini(messages) {
  const system = messages.filter((m) => m.role === "system").map((m) => contentToText(m.content)).join("\n\n");
  const contents = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    const role = m.role === "assistant" ? "model" : "user";
    let text = contentToText(m.content);
    if (m.role === "tool") text = `[tool result] ${text}`;
    if (m.tool_calls?.length) text += "\n" + JSON.stringify(m.tool_calls);
    if (!text) continue;
    if (contents.length && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += "\n\n" + text;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  const payload = { contents };
  if (system) payload.systemInstruction = { parts: [{ text: system }] };
  return payload;
}

/** بيقرا رد OpenAI-compatible ويطلّع النص والأدوات وسبب التوقف والتوكنز. */
function readCompletion(data) {
  const choice = data?.choices?.[0] || {};
  const msg = choice.message || {};
  const toolCalls = Array.isArray(msg.tool_calls) && msg.tool_calls.length ? msg.tool_calls : null;
  return {
    text: contentToText(msg.content),
    tool_calls: toolCalls,
    finish_reason: choice.finish_reason || (toolCalls ? "tool_calls" : "stop"),
    prompt_tokens: data?.usage?.prompt_tokens ?? 0,
    completion_tokens: data?.usage?.completion_tokens ?? 0,
  };
}

function paramMentioned(message, key) {
  return new RegExp(`(^|[^A-Za-z_])${key}([^A-Za-z_]|$)`, "i").test(String(message || ""));
}

/**
 * POST على مزوّد OpenAI-compatible مع إعادة محاولة ذكية:
 * لو المزوّد رفض باراميتر (400/422) بنشيله ونعيد، وبنبدّل max_tokens مع max_completion_tokens لو لازم.
 */
async function postChat(url, headers, payload, { stream = false, timeoutMs = 60000 } = {}) {
  const body = JSON.parse(JSON.stringify(payload));
  const dropped = [];
  const swapped = new Set();
  let lastRes = null;
  let lastData = null;

  for (let attempt = 0; attempt < 6; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = String(err?.name) === "TimeoutError" || String(err?.name) === "AbortError";
      throw new ProviderError(timedOut ? "المزوّد ماردّش في الوقت" : "مش قادر أوصل للمزوّد", 502, "upstream_unreachable");
    }
    if (res.ok) return { res, dropped, payload: body };

    const data = await res.clone().json().catch(() => null);
    lastRes = res;
    lastData = data;
    if (res.status !== 400 && res.status !== 422) return { res, dropped, payload: body, data };

    const message = data?.error?.message || data?.message || "";
    let hits = PASSTHROUGH.filter((k) => body[k] !== undefined && paramMentioned(message, k));

    // max_tokens / max_completion_tokens: بنجرب التبديل قبل الشيل.
    if (!hits.length && body.max_tokens !== undefined && paramMentioned(message, "max_tokens") && !swapped.has("max_tokens")) {
      swapped.add("max_tokens");
      const v = body.max_tokens;
      delete body.max_tokens;
      body.max_completion_tokens = v;
      dropped.push("max_tokens→max_completion_tokens");
      continue;
    }
    if (!hits.length && body.max_completion_tokens !== undefined && paramMentioned(message, "max_completion_tokens") && !swapped.has("max_completion_tokens")) {
      swapped.add("max_completion_tokens");
      const v = body.max_completion_tokens;
      delete body.max_completion_tokens;
      body.max_tokens = v;
      dropped.push("max_completion_tokens→max_tokens");
      continue;
    }
    if (!hits.length) return { res, dropped, payload: body, data };

    for (const k of hits) {
      delete body[k];
      dropped.push(k);
    }
    if (!stream && body.stream === true) delete body.stream;
  }
  return { res: lastRes, dropped, payload: body, data: lastData };
}

function upstreamError(res, data) {
  const msg = data?.error?.message || data?.message || "";
  const status = res?.status || 502;
  const detail = msg ? String(msg).slice(0, 200) : "";
  // 401/402/403: مفتاح المزوّد أو حد الاستهلاك. 429: حد المعدّل. الحالتين مش غلطة العميل.
  if (status === 401 || status === 402 || status === 403) {
    const e = new ProviderError("مفتاح المزوّد مش متاح أو خلص حدّه.", 503, "upstream_quota");
    e.detail = detail;
    return e;
  }
  if (status === 429) {
    const e = new ProviderError("المزوّد مشغول دلوقتي (حد معدّل الطلبات).", 503, "upstream_busy");
    e.detail = detail;
    return e;
  }
  const mapped = status === 400 || status === 404 || status === 409 || status === 422 ? status : 502;
  return new ProviderError(`المزوّد رجّع ${status}${detail ? ": " + detail : ""}`, mapped, "upstream_error");
}

export class ProviderError extends Error {
  constructor(message, status = 502, code = "upstream_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function targetConn(env, target) {
  const { providerById, keyById } = await import("../lib/routing.js");
  const provider = await providerById(env, target.provider_id);
  if (!provider) throw new ProviderError("المزوّد مش موجود", 503, "provider_missing");
  const key = await keyById(env, target.key_id);
  if (!key) throw new ProviderError("مفتاح المزوّد مش موجود أو اتشال", 503, "provider_key_missing");
  return { url: `${String(provider.base_url || "").replace(/\/+$/, "")}/chat/completions`, key };
}

/** نداء نموذج واحد من نماذج الموديل: مفتاح مزوّد بعينه + موديل عنده. */
export async function callTarget(env, target, messages, opts = {}) {
  const { url, key } = await targetConn(env, target);
  const payload = buildUpstreamPayload(target.upstream, messages, opts);
  const { res, dropped } = await postChat(url, { "content-type": "application/json", authorization: `Bearer ${key}` }, payload);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw upstreamError(res, data);
  const out = readCompletion(data);
  // رد فاضي مع finish_reason رد صالح (مثال: stop sequence طابق فورًا) — مش خطأ.
  const hasChoice = Array.isArray(data?.choices) && data.choices.length > 0;
  if (!out.text && !out.tool_calls && !hasChoice) throw new ProviderError("رد مش صالح من المزوّد", 502, "empty_upstream");
  return { ...out, dropped };
}

/** نفس النداء بس ستريمنج — بيرجّع الرد الخام للمزوّد. */
export async function streamTarget(env, target, messages, opts = {}) {
  const { url, key } = await targetConn(env, target);
  const payload = buildUpstreamPayload(target.upstream, messages, { ...opts, stream: true, stream_options: { include_usage: true } });
  const { res, dropped } = await postChat(url, { "content-type": "application/json", authorization: `Bearer ${key}` }, payload, { stream: true });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw upstreamError(res, data);
  }
  return { res, dropped };
}

async function callRoutedProvider(env, provider, key, model, messages, opts = {}) {
  const url = `${String(provider.base_url).replace(/\/$/, "")}/chat/completions`;
  const payload = buildUpstreamPayload(model.upstream, messages, opts);
  const { res, dropped } = await postChat(url, { "content-type": "application/json", authorization: `Bearer ${key}` }, payload);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw upstreamError(res, data);
  return { ...readCompletion(data), dropped };
}

async function callOpenAICompatible(env, model, messages, opts = {}) {
  const base = env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const key = env.OPENAI_API_KEY;
  if (!key) throw new ProviderError("مفتاح مزوّد الموديل غير مُعد على السيرفر", 500, "upstream_not_configured");
  const url = `${base.replace(/\/$/, "")}/chat/completions`;
  const payload = buildUpstreamPayload(model.upstream, messages, opts);
  const { res, dropped } = await postChat(url, { "content-type": "application/json", authorization: `Bearer ${key}` }, payload);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw upstreamError(res, data);
  return { ...readCompletion(data), dropped };
}

async function callGemini(env, model, messages, opts = {}) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new ProviderError("مفتاح مزوّد الموديل غير مُعد على السيرفر", 500, "upstream_not_configured");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.upstream)}:generateContent`;
  const payload = messagesToGemini(messages);
  const gen = {};
  if (opts.temperature !== undefined) gen.temperature = opts.temperature;
  if (opts.top_p !== undefined) gen.topP = opts.top_p;
  if (opts.max_tokens !== undefined) gen.maxOutputTokens = opts.max_tokens;
  if (opts.max_completion_tokens !== undefined) gen.maxOutputTokens = opts.max_completion_tokens;
  if (opts.stop !== undefined) gen.stopSequences = Array.isArray(opts.stop) ? opts.stop : [opts.stop];
  if (opts.response_format?.type === "json_object") gen.responseMimeType = "application/json";
  if (Object.keys(gen).length) payload.generationConfig = gen;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ProviderError(data?.error?.message || `خطأ من المزوّد (${res.status})`, 502, "upstream_error");
  }
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map((p) => p.text || "").join("");
  const usage = data?.usageMetadata || {};
  return {
    text,
    tool_calls: null,
    finish_reason: candidate?.finishReason === "STOP" ? "stop" : String(candidate?.finishReason || "stop").toLowerCase(),
    prompt_tokens: usage.promptTokenCount ?? 0,
    completion_tokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    thoughts_tokens: usage.thoughtsTokenCount ?? 0,
    dropped: opts.tools || opts.response_format?.type === "json_schema" ? ["tools/response_format (gemini direct)"] : [],
  };
}

async function callMock(env, model, messages, opts = {}) {
  const last = messages.filter((m) => m.role === "user").pop();
  const prompt = contentToText(last?.content);
  const wantsTools = Array.isArray(opts.tools) && opts.tools.length;
  return {
    text: wantsTools ? "" : `[رد تجريبي من ${model.name}] ${prompt.slice(0, 200)}`,
    tool_calls: wantsTools
      ? [{ id: "call_mock", type: "function", function: { name: opts.tools[0]?.function?.name || "tool", arguments: "{}" } }]
      : null,
    finish_reason: wantsTools ? "tool_calls" : "stop",
    prompt_tokens: estimateTokens(prompt),
    completion_tokens: 12,
    dropped: [],
  };
}

/** الأهداف اللي فشلت بحد استهلاك/مصادقة في آخر 10 دقايق بتتأخر لآخر الترتيب، من غير ما ترتيب الأساسي يتغير. */
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;

function isQuotaBlocked(t, now = Date.now()) {
  if (!t?.last_error || !t?.last_error_at) return false;
  const age = now - new Date(t.last_error_at).getTime();
  if (!(age >= 0 && age < QUOTA_COOLDOWN_MS)) return false;
  return /upstream_quota|upstream_busy/.test(String(t.last_error));
}

export function orderTargets(targets) {
  const now = Date.now();
  const ok = [];
  const blocked = [];
  for (const t of targets || []) (isQuotaBlocked(t, now) ? blocked : ok).push(t);
  return [...ok, ...blocked];
}

function allFailed(attempts) {
  const clientRejected =
    attempts.length > 0 && attempts.every((a) => a.code === "upstream_error" && a.status >= 400 && a.status < 500);
  const e = clientRejected
    ? new ProviderError("المزوّد رفض الطلب. راجع الباراميترز والمدخلات.", 502, "upstream_rejected")
    : new ProviderError("الخدمة مشغولة دلوقتي. جرّب تاني بعد شوية.", 503, "upstream_unavailable");
  e.attempts = attempts;
  return e;
}

async function runChain(env, targets, runner) {
  const { markTarget } = await import("../lib/models.js");
  const attempts = [];
  for (const t of orderTargets(targets)) {
    const label = `${t.provider_name || t.provider_id} · ${t.upstream}`;
    try {
      const out = await runner(t);
      if (t.id) await markTarget(env, t.id, { ok: true });
      return { ...out, target: { id: t.id, label, upstream: t.upstream, provider_id: t.provider_id }, attempts };
    } catch (err) {
      const code = err instanceof ProviderError ? err.code || "upstream_error" : "unexpected";
      const status = err instanceof ProviderError ? err.status : 502;
      const msg = err instanceof ProviderError ? err.message : "خطأ غير متوقع عند المزوّد";
      attempts.push({ label, code, status, error: msg, detail: err?.detail || "" });
      if (t.id) await markTarget(env, t.id, { ok: false, error: `${code}: ${msg}` });
    }
  }
  throw allFailed(attempts);
}

export async function callTargets(env, targets, messages, opts = {}) {
  return runChain(env, targets, (t) => callTarget(env, t, messages, opts));
}

export async function callModel(env, model, messages, opts = {}) {
  if (env.MOCK_UPSTREAM === "1") return callMock(env, model, messages, opts);
  // لو الموديل ليه نماذج مربوطة: بنجرّبهم بالترتيب، وأول واحد ينجح هو اللي بيرد.
  const { enabledTargets } = await import("../lib/models.js");
  const targets = await enabledTargets(env, model.name);
  if (targets.length) return callTargets(env, targets, messages, opts);
  // لو الموديل مربوط بمزوّد من لوحة التحكم، الطلب بيروح له هو (أي مزوّد متوافق مع OpenAI).
  if (model.provider_id) {
    const { providerById, activeProviderKey } = await import("../lib/routing.js");
    const provider = await providerById(env, model.provider_id);
    if (!provider) throw new ProviderError("المزوّد المربوط بالموديل غير موجود", 503, "provider_missing");
    if (!model.upstream) throw new ProviderError("الموديل مش مربوط بموديل عند المزوّد", 503, "upstream_missing");
    const key = await activeProviderKey(env, provider.id);
    if (!key) throw new ProviderError("مفيش مفتاح فعّال للمزوّد ده", 503, "provider_key_missing");
    return callRoutedProvider(env, provider, key, model, messages, opts);
  }
  switch (model.provider) {
    case "openai":
      return callOpenAICompatible(env, model, messages, opts);
    case "gemini":
      return callGemini(env, model, messages, opts);
    case "mock":
      return callMock(env, model, messages, opts);
    default:
      throw new ProviderError(`مزوّد غير معروف: ${model.provider}`, 500, "provider_unknown");
  }
}

export async function callModelStream(env, model, messages, opts = {}) {
  if (env.MOCK_UPSTREAM === "1") {
    const mock = await callMock(env, model, messages, opts);
    const payload =
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: "assistant", content: mock.text }, finish_reason: null }] })}\n\n` +
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: mock.prompt_tokens, completion_tokens: mock.completion_tokens } })}\n\n` +
      "data: [DONE]\n\n";
    return { res: new Response(payload, { headers: { "content-type": "text/event-stream" } }), target: { label: "mock" }, dropped: [] };
  }
  const { enabledTargets } = await import("../lib/models.js");
  const targets = await enabledTargets(env, model.name);
  if (!targets.length) {
    throw new ProviderError(
      "الردود المتدفقة متاحة بس للموديلات المربوطة بمزوّد متوافق مع OpenAI. الموديل ده مش مربوط.",
      400,
      "stream_not_supported"
    );
  }
  return runChain(env, targets, (t) => streamTarget(env, t, messages, opts));
}
