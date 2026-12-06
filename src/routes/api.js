import { all, one, run, newId, nowIso } from "../lib/db.js";
import { sha256Hex } from "../lib/auth.js";
import { json, bearer } from "../lib/http.js";
import { cairoDay, costMicros } from "../lib/money.js";
import { models, findModel, APP_NAME } from "../config.js";
import { callModel, ProviderError } from "../providers/index.js";

function errorBody(status, message, type = "invalid_request_error", code = null) {
  return { status, payload: { error: { message, type, code: code || type, param: null } } };
}

function apiError(status, message, type = "invalid_request_error", code = null) {
  const e = errorBody(status, message, type, code);
  return json(e.payload, e.status);
}

async function authenticate(env, request) {
  const token = bearer(request);
  if (!token) return { error: apiError(401, "مفيش مفتاح في الهيدر. ابعت Authorization: Bearer sk-suly-...", "authentication_error", "missing_api_key") };
  const hash = await sha256Hex(token);
  const row = await one(
    env,
    `SELECT k.id AS key_id, k.status AS key_status, u.*
       FROM api_keys k JOIN users u ON u.id = k.user_id
      WHERE k.key_hash = ?`,
    [hash]
  );
  if (!row) return { error: apiError(401, "مفتاح الـ API غير صحيح.", "authentication_error", "invalid_api_key") };
  if (row.key_status !== "active") return { error: apiError(401, "المفتاح ده متوقف. ولّد مفتاح جديد من لوحتك.", "authentication_error", "api_key_disabled") };
  if (row.status !== "active") return { error: apiError(403, "الحساب موقوف. كلم الإدارة.", "permission_error", "account_disabled") };
  return { user: row, keyId: row.key_id };
}

async function todaySpend(env, userId) {
  const row = await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS spend FROM requests WHERE user_id = ? AND day = ?", [
    userId,
    cairoDay(),
  ]);
  return row?.spend || 0;
}

async function record(env, { userId, model, promptTokens, completionTokens, cost, status, latency }) {
  await run(
    env,
    `INSERT INTO requests (id, user_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId("req_"), userId, cairoDay(), model, promptTokens, completionTokens, cost, status, latency, nowIso()]
  );
}

/**
 * منطق طلب الشات الواحد: تحقق الموديل، الرصيد، الحد اليومي، الخصم، التسجيل، والرد.
 * مستخدم في /v1/chat/completions وفي صفحة تجربة النماذج — نفس السلوك بالظبط في الاتنين.
 * بيرجع { status, payload, meta } وmeta فيها التكلفة والرصيد المتبقي بالميكرو (لو الطلب نجح).
 */
export async function runChatCompletion(env, user, keyId, body) {
  const modelName = body?.model;
  if (!modelName) return errorBody(400, "لازم تحدد اسم الموديل في حقل model.", "invalid_request_error", "missing_model");
  const model = findModel(env, modelName);
  if (!model) {
    const names = models(env).map((m) => m.name).join(", ");
    return errorBody(404, `الموديل ${modelName} غير متاح. المتاح: ${names}`, "invalid_request_error", "model_not_found");
  }
  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    return errorBody(400, "حقل messages لازم يكون قائمة فيها رسالة واحدة على الأقل.", "invalid_request_error", "invalid_messages");
  }
  if (body.stream === true) {
    return errorBody(400, "الردود المتدفقة (stream) غير مدعومة في المرحلة الأولى. ابعت الطلب بدون stream.", "invalid_request_error", "stream_not_supported");
  }

  if (user.balance_micros <= 0) {
    return errorBody(402, "الرصيد خلص. اطلب من الإدارة تضيف رصيد.", "insufficient_quota", "insufficient_balance");
  }
  const spentToday = await todaySpend(env, user.id);
  if (user.daily_cap_micros > 0 && spentToday >= user.daily_cap_micros) {
    return errorBody(429, "وصلت للحد اليومي. جرّب تاني بكرة أو اطلب رفع الحد.", "rate_limit_error", "daily_cap_reached");
  }

  const started = Date.now();
  let out;
  try {
    out = await callModel(env, model, body.messages);
  } catch (e) {
    const latency = Date.now() - started;
    const status = e instanceof ProviderError ? e.status : 502;
    await record(env, {
      userId: user.id,
      model: model.name,
      promptTokens: 0,
      completionTokens: 0,
      cost: 0,
      status,
      latency,
    });
    const message = e instanceof ProviderError ? e.message : "خطأ غير متوقع عند تنفيذ الطلب.";
    return errorBody(status, message, "upstream_error", e?.code || "upstream_error");
  }

  const latency = Date.now() - started;
  const cost = costMicros(model, out.prompt_tokens, out.completion_tokens);
  const newBalance = Math.max(0, user.balance_micros - cost);

  await run(env, "UPDATE users SET balance_micros = ?, updated_at = ? WHERE id = ?", [newBalance, nowIso(), user.id]);
  await run(env, "UPDATE api_keys SET last_used_at = ? WHERE id = ?", [nowIso(), keyId]);
  await record(env, {
    userId: user.id,
    model: model.name,
    promptTokens: out.prompt_tokens,
    completionTokens: out.completion_tokens,
    cost,
    status: 200,
    latency,
  });

  return {
    status: 200,
    meta: { cost, balance: newBalance },
    payload: {
      id: "chatcmpl-" + newId(""),
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: model.name,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: out.text },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: out.prompt_tokens,
        completion_tokens: out.completion_tokens,
        total_tokens: out.prompt_tokens + out.completion_tokens,
        cost_usd: cost / 1e6,
        balance_remaining_usd: newBalance / 1e6,
      },
    },
  };
}

export async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  if (path === "/v1/models" && method === "GET") {
    const auth = await authenticate(env, request);
    if (auth.error) return auth.error;
    return json({
      object: "list",
      data: models(env).map((m) => ({
        id: m.name,
        object: "model",
        created: 0,
        owned_by: APP_NAME,
        description: m.description || "",
        pricing: { input_per_million_usd: m.price_in / 1e6, output_per_million_usd: m.price_out / 1e6 },
      })),
    });
  }

  if (path === "/v1/me" && method === "GET") {
    const auth = await authenticate(env, request);
    if (auth.error) return auth.error;
    const spent = await todaySpend(env, auth.user.id);
    return json({
      email: auth.user.email,
      balance_usd: auth.user.balance_micros / 1e6,
      daily_cap_usd: auth.user.daily_cap_micros / 1e6,
      spent_today_usd: spent / 1e6,
    });
  }

  if (path === "/v1/chat/completions" && method === "POST") {
    const auth = await authenticate(env, request);
    if (auth.error) return auth.error;

    let body;
    try {
      body = await request.json();
    } catch {
      return apiError(400, "الجسم لازم يكون JSON صالح.", "invalid_request_error", "invalid_json");
    }

    const result = await runChatCompletion(env, auth.user, auth.keyId, body);
    return json(result.payload, result.status);
  }

  return apiError(404, `المسار ${path} غير موجود.`, "invalid_request_error", "not_found");
}
