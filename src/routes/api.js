import { all, one, run, newId, nowIso } from "../lib/db.js";
import { sha256Hex } from "../lib/auth.js";
import { json, bearer } from "../lib/http.js";
import { cairoDay, usdMicrosToEgp } from "../lib/money.js";
import { listModels, getModel, costMicros, isPriced, isFreeNow, getCost, chargeMicros } from "../lib/models.js";
import { APP_NAME } from "../config.js";
import { callModel, callModelStream, ProviderError } from "../providers/index.js";
import { getIdentity, withIdentity } from "../lib/identity.js";

function errorBody(status, message, type = "invalid_request_error", code = null, param = null) {
  return { status, payload: { error: { message, type, code: code || type, param } } };
}

function apiError(status, message, type = "invalid_request_error", code = null, param = null) {
  const e = errorBody(status, message, type, code, param);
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
  if (!row.email_verified_at) {
    return { error: apiError(403, "الحساب لسه مش متأكد. أكد بريدك من الموقع الأول.", "permission_error", "email_not_verified") };
  }
  return { user: row, keyId: row.key_id };
}

async function todaySpend(env, userId) {
  const row = await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS spend FROM requests WHERE user_id = ? AND day = ?", [
    userId,
    cairoDay(),
  ]);
  return row?.spend || 0;
}

async function record(env, { userId, keyId = null, model, promptTokens, completionTokens, cost, status, latency, targetLabel = "", attempts = "" }) {
  await run(
    env,
    `INSERT INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, attempts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId("req_"), userId, keyId, cairoDay(), model, promptTokens, completionTokens, cost, status, latency, nowIso(), targetLabel, attempts]
  );
}

/** الباراميترز اللي بنمررها زي ما العميل بعتها (متوافقة مع OpenAI). */
const CLIENT_PARAMS = [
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
];

// موديلات التفكير بترجع رد فاضي لو max_tokens صغير (بتحرق التوكنز في التفكير)، فبنرفعه لحد أدنى.
const MIN_MAX_TOKENS = 256;

function buildOpts(body) {
  const opts = {};
  for (const k of CLIENT_PARAMS) {
    if (body?.[k] !== undefined && body[k] !== null) opts[k] = body[k];
  }
  for (const k of ["max_tokens", "max_completion_tokens"]) {
    if (opts[k] !== undefined) {
      const n = Number(opts[k]);
      opts[k] = Number.isFinite(n) && n > 0 ? Math.max(Math.floor(n), MIN_MAX_TOKENS) : MIN_MAX_TOKENS;
    }
  }
  return opts;
}

function estimatePromptTokens(messages) {
  try {
    return Math.max(1, Math.ceil(JSON.stringify(messages || []).length / 4));
  } catch {
    return 1;
  }
}

function usageFields(cost, balance) {
  return {
    cost_egp: Number(usdMicrosToEgp(cost).toFixed(4)),
    balance_remaining_egp: Number(usdMicrosToEgp(balance).toFixed(2)),
    currency: "EGP",
  };
}

/**
 * ستريمنج SSE متوافق مع OpenAI: بنمرر chunks المزوّد زي ما هي، وبنحسب الاستهلاك من الـusage
 * أو من طول النص لو المزوّد مابعتش usage، وبنخصم بعد ما الستريم يخلص.
 */
export function streamThrough(env, { user, keyId, model, upstream, targetLabel, messages, costRow = null }) {
  const decoder = new TextDecoder();
  let buffer = "";
  let chars = 0;
  let usage = null;
  const started = Date.now();

  return upstream.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        let idx;
        while ((idx = buffer.indexOf("\n")) >= 0) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          const line = raw.trim();
          if (!line) continue;
          if (!line.startsWith("data:")) {
            controller.enqueue(new TextEncoder().encode(raw + "\n"));
            continue;
          }
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") continue; // بنبعت [DONE] بتاعنا في الآخر
          let parsed = null;
          try {
            parsed = JSON.parse(payload);
          } catch {
            controller.enqueue(new TextEncoder().encode(line + "\n\n"));
            continue;
          }
          if (parsed.usage) usage = parsed.usage;
          const delta = parsed.choices?.[0]?.delta;
          if (delta?.content) chars += String(delta.content).length;
          if (Array.isArray(delta?.tool_calls)) {
            for (const tc of delta.tool_calls) chars += String(tc?.function?.arguments || "").length;
          }
          controller.enqueue(new TextEncoder().encode(line + "\n\n"));
        }
      },
      async flush(controller) {
        // بعض المزوّدين بيتجاهلوا stream:true ويرجّعوا رد عادي — بنحوّله لـSSE هنا.
        const tail = buffer.trim();
        buffer = "";
        if (tail) {
          let obj = null;
          try {
            obj = JSON.parse(tail);
          } catch {}
          const msg = obj && Array.isArray(obj.choices) ? obj.choices[0]?.message || {} : null;
          if (msg) {
            if (obj.usage) usage = obj.usage;
            const content = String(msg.content || "");
            chars += content.length;
            const delta = { role: "assistant", content };
            if (Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
              delta.tool_calls = msg.tool_calls;
              for (const tc of msg.tool_calls) chars += String(tc?.function?.arguments || "").length;
            }
            const created = Math.floor(Date.now() / 1000);
            const id = "chatcmpl-" + newId("");
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model: model.name, choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`
              )
            );
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model: model.name, choices: [{ index: 0, delta: {}, finish_reason: obj.choices[0]?.finish_reason || "stop" }] })}\n\n`
              )
            );
          } else {
            chars += tail.length;
            const created = Math.floor(Date.now() / 1000);
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ id: "chatcmpl-" + newId(""), object: "chat.completion.chunk", created, model: model.name, choices: [{ index: 0, delta: { role: "assistant", content: tail }, finish_reason: null }] })}\n\n`
              )
            );
          }
        }
        const promptTokens = usage?.prompt_tokens ?? estimatePromptTokens(messages);
        const completionTokens = usage?.completion_tokens ?? Math.max(1, Math.ceil(chars / 4));
        const cost = chargeMicros(model, costRow, promptTokens, completionTokens) || 0;
        const balance = Math.max(0, (user.balance_micros || 0) - cost);
        try {
          await run(env, "UPDATE users SET balance_micros = ?, updated_at = ? WHERE id = ?", [balance, nowIso(), user.id]);
          if (keyId) await run(env, "UPDATE api_keys SET last_used_at = ? WHERE id = ?", [nowIso(), keyId]);
          await record(env, {
            userId: user.id,
            keyId,
            model: model.name,
            promptTokens,
            completionTokens,
            cost,
            status: 200,
            latency: Date.now() - started,
            targetLabel,
          });
        } catch {
          // لو التسجيل فشل مش بنقطع الرد على العميل
        }
        const finalChunk = {
          id: "chatcmpl-" + newId(""),
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model: model.name,
          choices: [],
          usage: {
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            total_tokens: promptTokens + completionTokens,
            ...usageFields(cost, balance),
          },
        };
        controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(finalChunk)}\n\n`));
        controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
      },
    })
  );
}

/**
 * منطق طلب الشات الواحد: تحقق الموديل، الرصيد، الحد اليومي، الخصم، التسجيل، والرد.
 * مستخدم في /v1/chat/completions وفي صفحة تجربة النماذج — نفس السلوك بالظبط في الاتنين.
 * بيرجع { status, payload, meta } أو { status, stream, headers } في حالة الستريمنج.
 */
export async function runChatCompletion(env, user, keyId, body) {
  const modelName = body?.model;
  if (!modelName) return errorBody(400, "لازم تحدد اسم الموديل في حقل model.", "invalid_request_error", "missing_model", "model");
  const model = await getModel(env, modelName);
  if (!model || !model.enabled) {
    const names = (await listModels(env)).map((m) => m.name).join(", ");
    return errorBody(404, `الموديل ${modelName} غير متاح. المتاح: ${names}`, "invalid_request_error", "model_not_found", "model");
  }
  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    return errorBody(400, "حقل messages لازم يكون قائمة فيها رسالة واحدة على الأقل.", "invalid_request_error", "invalid_messages", "messages");
  }

  if (user.balance_micros <= 0) {
    return errorBody(402, "الرصيد خلص. اطلب من الإدارة تضيف رصيد.", "insufficient_quota", "insufficient_balance");
  }
  const spentToday = await todaySpend(env, user.id);
  if (user.daily_cap_micros > 0 && spentToday >= user.daily_cap_micros) {
    return errorBody(429, "وصلت للحد اليومي. جرّب تاني بكرة أو اطلب رفع الحد.", "rate_limit_error", "daily_cap_reached");
  }

  const opts = buildOpts(body);
  const identity = await getIdentity(env);
  const hasTools = Array.isArray(opts.tools) && opts.tools.length > 0;
  const messages = withIdentity(body.messages, { identity, modelName: model.name, hasTools });

  const started = Date.now();

  if (body.stream === true) {
    let streamOut;
    try {
      streamOut = await callModelStream(env, model, messages, opts);
    } catch (e) {
      const status = e instanceof ProviderError ? e.status : 502;
      await record(env, {
        userId: user.id,
        keyId,
        model: model.name,
        promptTokens: 0,
        completionTokens: 0,
        cost: 0,
        status,
        latency: Date.now() - started,
        attempts: JSON.stringify(e?.attempts || []),
      });
      const message = e instanceof ProviderError ? e.message : "خطأ غير متوقع عند تنفيذ الطلب.";
      return errorBody(status, message, "upstream_error", e?.code || "upstream_error");
    }
    return {
      status: 200,
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache",
        "x-accel-buffering": "no",
      },
      stream: streamThrough(env, {
        user,
        keyId,
        model,
        upstream: streamOut.res.body,
        targetLabel: streamOut.target?.label || "",
        messages,
        costRow: await getCost(env, streamOut.target?.provider_id, streamOut.target?.upstream),
      }),
    };
  }

  let out;
  try {
    out = await callModel(env, model, messages, opts);
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : 502;
    await record(env, {
      userId: user.id,
      keyId,
      model: model.name,
      promptTokens: 0,
      completionTokens: 0,
      cost: 0,
      status,
      latency: Date.now() - started,
      attempts: JSON.stringify(e?.attempts || []),
    });
    const message = e instanceof ProviderError ? e.message : "خطأ غير متوقع عند تنفيذ الطلب.";
    return errorBody(status, message, "upstream_error", e?.code || "upstream_error");
  }

  const latency = Date.now() - started;
  const costRow = await getCost(env, out.target?.provider_id, out.target?.upstream);
  const cost = chargeMicros(model, costRow, out.prompt_tokens, out.completion_tokens) || 0;
  const newBalance = Math.max(0, user.balance_micros - cost);

  await run(env, "UPDATE users SET balance_micros = ?, updated_at = ? WHERE id = ?", [newBalance, nowIso(), user.id]);
  await run(env, "UPDATE api_keys SET last_used_at = ? WHERE id = ?", [nowIso(), keyId]);
  await record(env, {
    userId: user.id,
    keyId,
    model: model.name,
    promptTokens: out.prompt_tokens,
    completionTokens: out.completion_tokens,
    cost,
    status: 200,
    latency,
    targetLabel: out.target?.label || "",
    attempts: JSON.stringify(out.attempts || []),
  });

  const message = { role: "assistant", content: out.text || (out.tool_calls ? null : "") };
  if (out.tool_calls) message.tool_calls = out.tool_calls;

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
          message,
          finish_reason: out.finish_reason || (out.tool_calls ? "tool_calls" : "stop"),
        },
      ],
      usage: {
        prompt_tokens: out.prompt_tokens,
        completion_tokens: out.completion_tokens,
        total_tokens: out.prompt_tokens + out.completion_tokens,
        ...usageFields(cost, newBalance),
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
    const list = await listModels(env);
    return json({
      object: "list",
      data: list.map((m) => ({
        id: m.name,
        object: "model",
        created: 0,
        owned_by: APP_NAME,
        description: m.description || "",
        pricing: {
          currency: "EGP",
          input_per_million_egp: m.price_in_egp,
          output_per_million_egp: m.price_out_egp,
          priced: isPriced(m),
          free_now: isFreeNow(m),
          free_until: m.free_until || null,
        },
      })),
    });
  }

  if (path === "/v1/me" && method === "GET") {
    const auth = await authenticate(env, request);
    if (auth.error) return auth.error;
    const spent = await todaySpend(env, auth.user.id);
    return json({
      email: auth.user.email,
      currency: "EGP",
      balance_egp: Number(usdMicrosToEgp(auth.user.balance_micros).toFixed(2)),
      daily_cap_egp: Number(usdMicrosToEgp(auth.user.daily_cap_micros).toFixed(2)),
      spent_today_egp: Number(usdMicrosToEgp(spent).toFixed(4)),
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
    if (result.stream) return new Response(result.stream, { status: result.status, headers: result.headers });
    return json(result.payload, result.status);
  }

  return apiError(404, `المسار ${path} غير موجود.`, "invalid_request_error", "not_found");
}
