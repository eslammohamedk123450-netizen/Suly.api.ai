// محوّلات المزوّدين. البوابة بتتكلم OpenAI-compatible من برّه، والمزوّد بيتحدد من الإعداد.

function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || "").length / 4));
}

function messagesToGemini(messages) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    const role = m.role === "assistant" ? "model" : "user";
    const text = typeof m.content === "string"
      ? m.content
      : Array.isArray(m.content)
        ? m.content.map((p) => (typeof p === "string" ? p : p.text || "")).join("")
        : String(m.content ?? "");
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

async function callRoutedProvider(env, provider, key, model, messages) {
  const res = await fetch(`${String(provider.base_url).replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: model.upstream, messages }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ProviderError(data?.error?.message || `خطأ من المزوّد (${res.status})`, 502, "upstream_error");
  }
  return {
    text: data?.choices?.[0]?.message?.content ?? "",
    prompt_tokens: data?.usage?.prompt_tokens ?? 0,
    completion_tokens: data?.usage?.completion_tokens ?? 0,
  };
}

async function callOpenAICompatible(env, model, messages) {
  const base = env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const key = env.OPENAI_API_KEY;
  if (!key) throw new ProviderError("مفتاح مزوّد الموديل غير مُعد على السيرفر", 500, "upstream_not_configured");
  const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: model.upstream, messages }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ProviderError(
      data?.error?.message || `خطأ من المزوّد (${res.status})`,
      502,
      "upstream_error"
    );
  }
  const text = data?.choices?.[0]?.message?.content ?? "";
  return {
    text,
    prompt_tokens: data?.usage?.prompt_tokens ?? 0,
    completion_tokens: data?.usage?.completion_tokens ?? 0,
  };
}

async function callGemini(env, model, messages) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new ProviderError("مفتاح مزوّد الموديل غير مُعد على السيرفر", 500, "upstream_not_configured");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.upstream)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(messagesToGemini(messages)),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ProviderError(
      data?.error?.message || `خطأ من المزوّد (${res.status})`,
      502,
      "upstream_error"
    );
  }
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map((p) => p.text || "").join("");
  const usage = data?.usageMetadata || {};
  // توكنز التفكير بتتحسب ضمن سعر الخرج عند Google، فلازم تتضاف للتكلفة.
  return {
    text,
    prompt_tokens: usage.promptTokenCount ?? 0,
    completion_tokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    thoughts_tokens: usage.thoughtsTokenCount ?? 0,
  };
}

async function callMock(env, model, messages) {
  const last = messages.filter((m) => m.role === "user").pop();
  const prompt = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
  return {
    text: `[رد تجريبي من ${model.name}] ${prompt.slice(0, 200)}`,
    prompt_tokens: estimateTokens(prompt),
    completion_tokens: 12,
  };
}

export class ProviderError extends Error {
  constructor(message, status = 502, code = "upstream_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function callModel(env, model, messages) {
  if (env.MOCK_UPSTREAM === "1") return callMock(env, model, messages);
  // لو الموديل مربوط بمزوّد من لوحة التحكم، الطلب بيروح له هو (أي مزوّد متوافق مع OpenAI).
  if (model.provider_id) {
    const { providerById, activeProviderKey } = await import("../lib/routing.js");
    const provider = await providerById(env, model.provider_id);
    if (!provider) throw new ProviderError("المزوّد المربوط بالموديل غير موجود", 503, "provider_missing");
    if (!model.upstream) throw new ProviderError("الموديل مش مربوط بموديل عند المزوّد", 503, "upstream_missing");
    const key = await activeProviderKey(env, provider.id);
    if (!key) throw new ProviderError("مفيش مفتاح فعّال للمزوّد ده", 503, "provider_key_missing");
    return callRoutedProvider(env, provider, key, model, messages);
  }
  switch (model.provider) {
    case "openai":
      return callOpenAICompatible(env, model, messages);
    case "gemini":
      return callGemini(env, model, messages);
    case "mock":
      return callMock(env, model, messages);
    default:
      throw new ProviderError(`مزوّد غير معروف: ${model.provider}`, 500, "provider_unknown");
  }
}
