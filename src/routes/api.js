import { all, one, run, newId, nowIso } from "../lib/db.js";
import { sha256Hex } from "../lib/auth.js";
import { json, bearer } from "../lib/http.js";
import { cairoDay, usdMicrosToEgp, egpRate } from "../lib/money.js";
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

async function authenticate(env, request, url = null) {
  // المفتاح من الهيدر بس — مفيش قبول للمفتاح في الـquery string (بيتسجل في اللوجات وبيتسرب).
  const token = bearer(request) || request.headers.get("x-api-key") || request.headers.get("x-goog-api-key");
  if (!token) return { error: apiError(401, "مفيش مفتاح في الهيدر. ابعت Authorization: Bearer sk-suly-...", "authentication_error", "missing_api_key") };
  const hash = await sha256Hex(token);
  const row = await one(
    env,
    `SELECT k.id AS key_id, k.status AS key_status, k.cap_micros AS key_cap, k.expires_at AS key_expires,
            (SELECT COALESCE(SUM(r.cost_micros),0) FROM requests r WHERE r.key_id = k.id) AS key_spend,
            u.*
       FROM api_keys k JOIN users u ON u.id = k.user_id
      WHERE k.key_hash = ?`,
    [hash]
  );
  if (!row) return { error: apiError(401, "مفتاح الـ API غير صحيح.", "authentication_error", "invalid_api_key") };
  if (row.key_status !== "active") return { error: apiError(401, "المفتاح ده متوقف. ولّد مفتاح جديد من لوحتك.", "authentication_error", "api_key_disabled") };
  if (row.key_expires && Date.parse(row.key_expires) <= Date.now()) {
    return { error: apiError(401, "المفتاح ده انتهت مدته. اعمل مفتاح جديد من صفحة المفاتيح.", "authentication_error", "api_key_expired") };
  }
  if (Number(row.key_cap) > 0 && Number(row.key_spend) >= Number(row.key_cap)) {
    return { error: apiError(429, "المفتاح ده وصل لسقف استهلاكه. ارفع السقف من صفحة المفاتيح أو اعمل مفتاح جديد.", "rate_limit_error", "key_cap_reached") };
  }
  if (row.status !== "active") return { error: apiError(403, "الحساب موقوف. كلم الإدارة.", "permission_error", "account_disabled") };
  if (!row.email_verified_at) {
    return { error: apiError(403, "الحساب لسه مش متأكد. أكد بريدك من الموقع الأول.", "permission_error", "email_not_verified") };
  }
  return { user: row, keyId: row.key_id };
}

/**
 * خصم ذرّي: UPDATE مشروط بالرصيد، وسطر السجل في نفس الـbatch.
 * لو الصف مش اتغير (الرصيد مبقاش يكفي) بنرجّع ok=false — بس السجل بيتكتب برضه.
 */
async function debitAndRecord(env, { user, keyId = null, model, promptTokens, completionTokens, cost, status, latency, targetLabel = "", attempts = "" }) {
  const now = nowIso();
  const stmts = [
    env.DB.prepare("UPDATE users SET balance_micros = balance_micros - ?, updated_at = ? WHERE id = ? AND balance_micros >= ?").bind(
      cost,
      now,
      user.id,
      cost
    ),
    env.DB.prepare(
      `INSERT INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, attempts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(newId("req_"), user.id, keyId, cairoDay(), model, promptTokens, completionTokens, cost, status, latency, now, targetLabel, attempts),
  ];
  if (keyId) stmts.push(env.DB.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?").bind(now, keyId));
  const res = await env.DB.batch(stmts);
  const changes = Number(res?.[0]?.meta?.changes ?? res?.[0]?.changes ?? 0);
  return { ok: changes > 0, balance: Math.max(0, (Number(user.balance_micros) || 0) - cost) };
}

/** أقصى عدد توكنز إخراج يقدر يدفعه المبلغ المتاح (بالميكرو). */
function affordableTokens(microsBudget, priceEgpPerMillion, rate) {
  const per = Number(priceEgpPerMillion) / (Number(rate) || 60);
  if (!(per > 0)) return Infinity;
  return Math.max(0, Math.floor(Number(microsBudget) / per));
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

// بنحترم max_tokens زي ما العميل طلبه. (موديلات التفكير ممكن ترجّع رد فاضي لو الرقم صغير جدًا،
// وده سلوك العميل نفسه — مش بنرفعه من غير علمه.)
const MIN_MAX_TOKENS = 1;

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
  let settled = false;

  // الخصم بيحصل مرة واحدة بس: سواء الستريم خلص (flush) أو العميل قطع الاتصال (cancel).
  async function settle() {
    if (settled) return { promptTokens: 0, completionTokens: 0, cost: 0, balance: Number(user.balance_micros) || 0 };
    settled = true;
    const promptTokens = usage?.prompt_tokens ?? estimatePromptTokens(messages);
    const completionTokens = usage?.completion_tokens ?? Math.max(1, Math.ceil(chars / 4));
    const cost = chargeMicros(model, costRow, promptTokens, completionTokens) || 0;
    try {
      const out = await debitAndRecord(env, {
        user,
        keyId,
        model: model.name,
        promptTokens,
        completionTokens,
        cost,
        status: 200,
        latency: Date.now() - started,
        targetLabel,
      });
      return { promptTokens, completionTokens, cost, balance: out.balance };
    } catch (err) {
      console.log("stream-settle-failed", String(err && err.message ? err.message : err).slice(0, 200));
      return { promptTokens, completionTokens, cost, balance: Math.max(0, (Number(user.balance_micros) || 0) - cost) };
    }
  }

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
        const settledNow = await settle();
        const promptTokens = settledNow.promptTokens;
        const completionTokens = settledNow.completionTokens;
        const cost = settledNow.cost;
        const balance = settledNow.balance;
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
      // العميل قطع الاتصال في نص الرد: بنحاسب على اللي اتصرف فعلًا.
      async cancel() {
        await settle();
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

  // الموديل المجاني بيشتغل حتى لو الرصيد صفر — غير كده أي حساب جديد مش هيقدر يجربه.
  const freeNow = isFreeNow(model);
  if (!freeNow && user.balance_micros <= 0) {
    return errorBody(402, "الرصيد خلص. اطلب من الإدارة تضيف رصيد.", "insufficient_quota", "insufficient_balance");
  }
  // سقف المفتاح ومدته بيتفرضوا هنا كمان مش في الصفحة بس
  let keyBudget = null;
  if (keyId) {
    const keyRow = await one(env, "SELECT status, cap_micros, expires_at FROM api_keys WHERE id = ?", [keyId]);
    if (keyRow) {
      if (keyRow.status !== "active") {
        return errorBody(401, "المفتاح ده متوقف.", "authentication_error", "api_key_disabled");
      }
      if (keyRow.expires_at && Date.parse(keyRow.expires_at) <= Date.now()) {
        return errorBody(401, "المفتاح ده انتهت مدته. اعمل مفتاح جديد من صفحة المفاتيح.", "authentication_error", "api_key_expired");
      }
      if (Number(keyRow.cap_micros) > 0) {
        const ks = await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS spend FROM requests WHERE key_id = ?", [keyId]);
        keyBudget = Math.max(0, Number(keyRow.cap_micros) - Number(ks?.spend || 0));
        if (Number(ks?.spend || 0) >= Number(keyRow.cap_micros)) {
          return errorBody(429, "المفتاح ده وصل لسقف استهلاكه. ارفع السقف من صفحة المفاتيح أو اعمل مفتاح جديد.", "rate_limit_error", "key_cap_reached");
        }
      }
    }
  }
  const spentToday = await todaySpend(env, user.id);
  if (user.daily_cap_micros > 0 && spentToday >= user.daily_cap_micros) {
    return errorBody(429, "وصلت للحد اليومي. جرّب تاني بكرة أو اطلب رفع الحد.", "rate_limit_error", "daily_cap_reached");
  }

  const opts = buildOpts(body);
  const identity = await getIdentity(env);
  const hasTools = Array.isArray(opts.tools) && opts.tools.length > 0;
  const messages = withIdentity(body.messages, { identity, modelName: model.name, hasTools });

  // سقف المخرجات = أقل ميزانية من الرصيد والحد اليومي وسقف المفتاح.
  {
    const rate = egpRate();
    let budget = freeNow ? Number.MAX_SAFE_INTEGER : Number(user.balance_micros) || 0;
    if (Number(user.daily_cap_micros) > 0) budget = Math.min(budget, Math.max(0, Number(user.daily_cap_micros) - spentToday));
    if (keyBudget !== null) budget = Math.min(budget, keyBudget);
    const promptTokens = estimatePromptTokens(messages);
    const inCost = Math.ceil((promptTokens * (Number(model.price_in_egp) || 0)) / rate);
    const left = budget - inCost;
    if (left <= 0) {
      return errorBody(402, "الرصيد مش كافي للطلب ده. اشحن رصيدك أو اختصر الطلب.", "insufficient_quota", "insufficient_balance");
    }
    // بنقارن (المصروف + التكلفة المتوقعة) بالسقف قبل الإرسال، وبنحدد max_tokens باللي فاضل.
    const affordable = affordableTokens(left, model.price_out_egp, rate);
    const requested = Number(opts.max_tokens);
    if (Number.isFinite(affordable)) {
      const cap = Math.max(1, affordable);
      opts.max_tokens = Number.isFinite(requested) && requested > 0 ? Math.min(requested, cap) : cap;
    } else if (Number.isFinite(requested) && requested > 0) {
      opts.max_tokens = requested;
    }
    if (Number.isFinite(affordable) && affordable < 1) {
      return errorBody(402, "الرصيد مش كافي لأي رد على الطلب ده. اشحن رصيدك الأول.", "insufficient_quota", "insufficient_balance");
    }
  }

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
      console.log("upstream-error", model.name, status, e?.code || "", String(e?.message || "").slice(0, 300));
      return errorBody(status, "الموديل مش متاح دلوقتي. جرّب تاني بعد لحظة أو جرّب موديل تاني.", "upstream_error", e?.code || "upstream_error");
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
    console.log("upstream-error", model.name, status, e?.code || "", String(e?.message || "").slice(0, 300));
    return errorBody(status, "الموديل مش متاح دلوقتي. جرّب تاني بعد لحظة أو جرّب موديل تاني.", "upstream_error", e?.code || "upstream_error");
  }

  const latency = Date.now() - started;
  const costRow = await getCost(env, out.target?.provider_id, out.target?.upstream);
  const cost = chargeMicros(model, costRow, out.prompt_tokens, out.completion_tokens) || 0;

  const charged = await debitAndRecord(env, {
    user,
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
  const newBalance = charged.balance;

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


// ---------- توافق مع صيغ تانية (Anthropic / Gemini) ----------

function textFromBlocks(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b) => b && (b.type === "text" || b.type === "input_text" || b.type === "output_text") && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
}

// ---------- صور وصوت: تحويل بين الصيغ ----------

const IMAGE_MIME = /^image\//i;

/** نوع الصوت بصيغة OpenAI (wav/mp3/…) من نوع الملف. */
function audioFormatFromMime(mime) {
  const m = String(mime || "").toLowerCase();
  if (m.includes("wav") || m.includes("wave")) return "wav";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  if (m.includes("mp4") || m.includes("m4a") || m.includes("aac")) return "m4a";
  if (m.includes("ogg") || m.includes("opus")) return "ogg";
  if (m.includes("webm")) return "webm";
  if (m.includes("flac")) return "flac";
  return "wav";
}

/** بلوك صورة/صوت بصيغة Anthropic → جزء OpenAI (image_url أو input_audio). */
function anthropicMediaToOpenAiPart(b) {
  const type = String(b?.type || "");
  const src = b?.source || {};
  if (type === "image") {
    if (src.type === "base64" && src.data) {
      const mime = src.media_type || "image/png";
      return { type: "image_url", image_url: { url: `data:${mime};base64,${src.data}` } };
    }
    if (src.type === "url" && src.url) return { type: "image_url", image_url: { url: src.url } };
    return null;
  }
  if (type === "audio" || type === "input_audio") {
    const data = b?.input_audio?.data || src.data || b?.data;
    if (!data) return null;
    const mime = b?.input_audio?.mime_type || src.media_type || b?.media_type || "audio/wav";
    return {
      type: "input_audio",
      input_audio: { data, format: b?.input_audio?.format || audioFormatFromMime(mime) },
    };
  }
  return null;
}

/** جزء Gemini (inlineData / fileData) → جزء OpenAI. */
function geminiMediaToOpenAiPart(p) {
  const inline = p?.inlineData || p?.inline_data;
  if (inline && inline.data) {
    const mime = inline.mimeType || inline.mime_type || "application/octet-stream";
    if (IMAGE_MIME.test(mime)) return { type: "image_url", image_url: { url: `data:${mime};base64,${inline.data}` } };
    if (/^audio\//i.test(mime)) return { type: "input_audio", input_audio: { data: inline.data, format: audioFormatFromMime(mime) } };
    return null;
  }
  const file = p?.fileData || p?.file_data;
  if (file) {
    const mime = file.mimeType || file.mime_type || "";
    const uri = file.fileUri || file.file_uri || "";
    if (uri && IMAGE_MIME.test(mime)) return { type: "image_url", image_url: { url: uri } };
    return null;
  }
  return null;
}

/** data URL أو رابط → بلوك صورة بصيغة Anthropic. */
function anthropicImageBlockFromUrl(url) {
  const m = /^data:([^;]+);base64,([\s\S]*)$/.exec(String(url || ""));
  if (m) return { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } };
  if (url) return { type: "image", source: { type: "url", url: String(url) } };
  return null;
}

/** data URL أو رابط → جزء صورة بصيغة Gemini. */
function geminiImagePartFromUrl(url) {
  const m = /^data:([^;]+);base64,([\s\S]*)$/.exec(String(url || ""));
  if (m) return { inlineData: { mimeType: m[1], data: m[2] } };
  if (url) return { fileData: { mimeType: "image/*", fileUri: String(url) } };
  return null;
}

/** رد OpenAI ممكن يكون content نص أو مصفوفة أجزاء؛ بنوحّدها. */
function openAiContentParts(msg) {
  if (Array.isArray(msg?.content)) return msg.content.filter(Boolean);
  if (typeof msg?.content === "string" && msg.content) return [{ type: "text", text: msg.content }];
  return [];
}

function anthropicToolsToOpenAi(tools) {
  const out = [];
  for (const t of Array.isArray(tools) ? tools : []) {
    if (!t || !t.name) continue;
    out.push({
      type: "function",
      function: { name: t.name, description: t.description || "", parameters: t.input_schema || { type: "object", properties: {} } },
    });
  }
  return out;
}

/** جسم Anthropic /v1/messages → جسم OpenAI. */
function anthropicToOpenAi(body, fallbackModel) {
  const messages = [];
  const sys = textFromBlocks(body?.system);
  if (sys.trim()) messages.push({ role: "system", content: sys });

  for (const m of Array.isArray(body?.messages) ? body.messages : []) {
    const role = m?.role === "assistant" ? "assistant" : "user";
    if (!Array.isArray(m?.content)) {
      const text = textFromBlocks(m?.content);
      if (text.trim()) messages.push({ role, content: text });
      continue;
    }
    const texts = [];
    const parts = [];
    const toolUses = [];
    const toolResults = [];
    for (const b of m.content) {
      if (!b) continue;
      if (b.type === "text" && typeof b.text === "string") {
        texts.push(b.text);
        parts.push({ type: "text", text: b.text });
      } else if (b.type === "image" || b.type === "audio" || b.type === "input_audio") {
        const part = anthropicMediaToOpenAiPart(b);
        if (part) parts.push(part);
      } else if (b.type === "tool_use") toolUses.push(b);
      else if (b.type === "tool_result") toolResults.push(b);
    }
    for (const tr of toolResults) {
      const c = typeof tr.content === "string" ? tr.content : textFromBlocks(tr.content);
      messages.push({ role: "tool", tool_call_id: tr.tool_use_id || "", content: c || "" });
    }
    if (toolUses.length) {
      messages.push({
        role: "assistant",
        content: texts.join("\n") || null,
        tool_calls: toolUses.map((tu) => ({
          id: tu.id || "toolu_" + newId(""),
          type: "function",
          function: { name: tu.name || "tool", arguments: JSON.stringify(tu.input || {}) },
        })),
      });
    } else if (parts.some((p) => p.type !== "text")) {
      // رسالة فيها صورة أو صوت: بتروح كأجزاء (multi-part) مش كنص
      if (role === "assistant") {
        const text = texts.join("\n");
        if (text.trim()) messages.push({ role, content: text });
      } else {
        messages.push({ role, content: parts });
      }
    } else if (texts.length) {
      const text = texts.join("\n");
      if (text.trim()) messages.push({ role, content: text });
    }
  }

  const out = { model: body?.model || fallbackModel || "", messages };
  if (body?.max_tokens !== undefined) out.max_tokens = body.max_tokens;
  if (body?.temperature !== undefined) out.temperature = body.temperature;
  if (body?.top_p !== undefined) out.top_p = body.top_p;
  if (Array.isArray(body?.stop_sequences) && body.stop_sequences.length) out.stop = body.stop_sequences;
  if (body?.stream === true) out.stream = true;

  const tools = anthropicToolsToOpenAi(body?.tools);
  if (tools.length) {
    out.tools = tools;
    const tc = body?.tool_choice;
    if (tc && tc.type === "any") out.tool_choice = "required";
    else if (tc && tc.type === "tool" && tc.name) out.tool_choice = { type: "function", function: { name: tc.name } };
    else if (tc && tc.type === "auto") out.tool_choice = "auto";
  }
  return out;
}

/** رد OpenAI → رد Anthropic (غير ستريمنج). */
function openAiToAnthropic(payload) {
  const choice = payload?.choices?.[0] || {};
  const msg = choice.message || {};
  const u = payload?.usage || {};
  const content = [];
  for (const part of openAiContentParts(msg)) {
    const t = String(part?.type || "");
    if (t === "text" && typeof part.text === "string") {
      if (part.text) content.push({ type: "text", text: part.text });
    } else if (t === "image_url" || t === "image") {
      const url = typeof part.image_url === "string" ? part.image_url : part.image_url?.url || part.url || "";
      const block = anthropicImageBlockFromUrl(url);
      if (block) content.push(block);
    }
  }
  let hasTool = false;
  for (const tc of Array.isArray(msg.tool_calls) ? msg.tool_calls : []) {
    hasTool = true;
    let input = {};
    try {
      input = JSON.parse(tc.function?.arguments || "{}");
    } catch {
      input = {};
    }
    content.push({ type: "tool_use", id: tc.id || "toolu_" + newId(""), name: tc.function?.name || "tool", input });
  }
  const fr = choice.finish_reason;
  return {
    id: "msg_" + newId(""),
    type: "message",
    role: "assistant",
    model: payload?.model || "",
    content,
    stop_reason: hasTool ? "tool_use" : fr === "length" ? "max_tokens" : "end_turn",
    stop_sequence: null,
    usage: { input_tokens: u.prompt_tokens || 0, output_tokens: u.completion_tokens || 0 },
  };
}

function authMessage(status) {
  if (status === 403) return "المفتاح متوقف أو الحساب موقوف أو البريد لسه مش متأكد.";
  if (status === 429) return "وصلت للحد اليومي.";
  return "مفتاح الـ API غير صحيح أو ناقص. ابعت Authorization: Bearer sk-suly-...";
}

function anthropicError(status, message, type = "invalid_request_error") {
  const map = { 401: "authentication_error", 403: "permission_error", 404: "not_found_error", 429: "rate_limit_error", 402: "insufficient_quota" };
  return json({ type: "error", error: { type: map[status] || type, message } }, status);
}

function geminiToolsToOpenAi(tools) {
  const out = [];
  for (const t of Array.isArray(tools) ? tools : []) {
    for (const fd of Array.isArray(t?.functionDeclarations) ? t.functionDeclarations : []) {
      if (!fd || !fd.name) continue;
      out.push({
        type: "function",
        function: { name: fd.name, description: fd.description || "", parameters: fd.parameters || { type: "object", properties: {} } },
      });
    }
  }
  return out;
}

/** جسم Gemini generateContent → جسم OpenAI. */
function geminiToOpenAi(body, modelName) {
  const messages = [];
  const sysParts = body?.systemInstruction?.parts || body?.system_instruction?.parts;
  if (Array.isArray(sysParts)) {
    const sys = sysParts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("\n");
    if (sys.trim()) messages.push({ role: "system", content: sys });
  }
  for (const c of Array.isArray(body?.contents) ? body.contents : []) {
    const parts = Array.isArray(c?.parts) ? c.parts : [];
    const texts = [];
    const contentParts = [];
    const calls = [];
    const responses = [];
    for (const p of parts) {
      if (!p) continue;
      if (typeof p.text === "string") {
        texts.push(p.text);
        contentParts.push({ type: "text", text: p.text });
      } else if (p.functionCall) calls.push(p.functionCall);
      else if (p.functionResponse) responses.push(p.functionResponse);
      else {
        const media = geminiMediaToOpenAiPart(p);
        if (media) contentParts.push(media);
      }
    }
    for (const r of responses) {
      messages.push({ role: "tool", tool_call_id: "call_" + (r.name || "tool"), content: JSON.stringify(r.response ?? {}) });
    }
    if (calls.length) {
      messages.push({
        role: "assistant",
        content: texts.join("") || null,
        tool_calls: calls.map((fc) => ({
          id: "call_" + (fc.name || "tool"),
          type: "function",
          function: { name: fc.name || "tool", arguments: JSON.stringify(fc.args || {}) },
        })),
      });
    } else if (contentParts.some((p) => p.type !== "text")) {
      // صورة أو صوت في parts → بتروح كأجزاء (multi-part)
      if (c?.role === "model") {
        const text = texts.join("");
        if (text.trim()) messages.push({ role: "assistant", content: text });
      } else {
        messages.push({ role: "user", content: contentParts });
      }
    } else if (texts.length) {
      const text = texts.join("");
      if (text.trim()) messages.push({ role: c?.role === "model" ? "assistant" : "user", content: text });
    }
  }
  const gc = body?.generationConfig || body?.generation_config || {};
  const out = { model: modelName, messages };
  if (gc.temperature !== undefined) out.temperature = gc.temperature;
  if (gc.topP !== undefined) out.top_p = gc.topP;
  if (gc.maxOutputTokens !== undefined) out.max_tokens = gc.maxOutputTokens;
  if (Array.isArray(gc.stopSequences) && gc.stopSequences.length) out.stop = gc.stopSequences;
  const tools = geminiToolsToOpenAi(body?.tools);
  if (tools.length) out.tools = tools;
  return out;
}

/** رد OpenAI → رد Gemini (غير ستريمنج). */
function openAiToGemini(payload) {
  const choice = payload?.choices?.[0] || {};
  const msg = choice.message || {};
  const u = payload?.usage || {};
  const parts = [];
  for (const part of openAiContentParts(msg)) {
    const t = String(part?.type || "");
    if (t === "text" && typeof part.text === "string") {
      if (part.text) parts.push({ text: part.text });
    } else if (t === "image_url" || t === "image") {
      const url = typeof part.image_url === "string" ? part.image_url : part.image_url?.url || part.url || "";
      const g = geminiImagePartFromUrl(url);
      if (g) parts.push(g);
    }
  }
  for (const tc of Array.isArray(msg.tool_calls) ? msg.tool_calls : []) {
    let args = {};
    try {
      args = JSON.parse(tc.function?.arguments || "{}");
    } catch {
      args = {};
    }
    parts.push({ functionCall: { name: tc.function?.name || "tool", args } });
  }
  return {
    candidates: [
      {
        content: { parts, role: "model" },
        finishReason: choice.finish_reason === "length" ? "MAX_TOKENS" : "STOP",
        index: 0,
        safetyRatings: [],
      },
    ],
    usageMetadata: {
      promptTokenCount: u.prompt_tokens || 0,
      candidatesTokenCount: u.completion_tokens || 0,
      totalTokenCount: u.total_tokens || (u.prompt_tokens || 0) + (u.completion_tokens || 0),
    },
    modelVersion: payload?.model || "",
  };
}

function geminiError(status, message) {
  const map = { 400: "INVALID_ARGUMENT", 401: "UNAUTHENTICATED", 403: "PERMISSION_DENIED", 404: "NOT_FOUND", 429: "RESOURCE_EXHAUSTED", 402: "RESOURCE_EXHAUSTED", 502: "INTERNAL" };
  return json({ error: { code: status, message, status: map[status] || "INTERNAL" } }, status);
}

// ---------- ستريمنج بصيغة Anthropic ----------

function sseFrame(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * بيقرا SSE بتاع OpenAI (اللي streamThrough بيبعته) ويحوّله لأحداث Anthropic:
 * message_start → content_block_* → message_delta → message_stop.
 */
function anthropicStreamFromOpenAi(upstream, { modelName }) {
  const decoder = new TextDecoder();
  const enc = new TextEncoder();
  const id = "msg_" + newId("");
  let buffer = "";
  let blockIndex = -1;
  let textOpen = false;
  let stopReason = "stop";
  let usage = null;
  let chars = 0;
  const toolBlocks = new Map();

  const stopText = (controller) => {
    if (!textOpen) return;
    controller.enqueue(enc.encode(sseFrame("content_block_stop", { type: "content_block_stop", index: blockIndex })));
    textOpen = false;
  };

  return upstream.pipeThrough(
    new TransformStream({
      start(controller) {
        controller.enqueue(
          enc.encode(
            sseFrame("message_start", {
              type: "message_start",
              message: {
                id,
                type: "message",
                role: "assistant",
                model: modelName,
                content: [],
                stop_reason: null,
                stop_sequence: null,
                // الأرقام الحقيقية بتيجي من upstream في message_delta — مش من تقدير محلي.
                usage: { input_tokens: 0, output_tokens: 0 },
              },
            })
          )
        );
        controller.enqueue(enc.encode(sseFrame("ping", { type: "ping" })));
      },
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        let idx;
        while ((idx = buffer.indexOf("\n")) >= 0) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          const line = raw.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          let parsed = null;
          try {
            parsed = JSON.parse(payload);
          } catch {
            continue;
          }
          if (parsed.usage) usage = parsed.usage;
          const choice = parsed.choices?.[0];
          const delta = choice?.delta || {};
          if (typeof delta.content === "string" && delta.content) {
            if (!textOpen) {
              blockIndex += 1;
              textOpen = true;
              controller.enqueue(
                enc.encode(sseFrame("content_block_start", { type: "content_block_start", index: blockIndex, content_block: { type: "text", text: "" } }))
              );
            }
            chars += delta.content.length;
            controller.enqueue(
              enc.encode(sseFrame("content_block_delta", { type: "content_block_delta", index: blockIndex, delta: { type: "text_delta", text: delta.content } }))
            );
          }
          if (Array.isArray(delta.tool_calls)) {
            for (const tc of delta.tool_calls) {
              const key = tc.index ?? 0;
              let st = toolBlocks.get(key);
              if (!st) {
                stopText(controller);
                blockIndex += 1;
                st = { blockIndex, args: "" };
                toolBlocks.set(key, st);
                controller.enqueue(
                  enc.encode(
                    sseFrame("content_block_start", {
                      type: "content_block_start",
                      index: st.blockIndex,
                      content_block: { type: "tool_use", id: tc.id || "toolu_" + newId(""), name: tc.function?.name || "tool", input: {} },
                    })
                  )
                );
              }
              const frag = tc.function?.arguments || "";
              if (frag) {
                st.args += frag;
                chars += frag.length;
                controller.enqueue(
                  enc.encode(
                    sseFrame("content_block_delta", { type: "content_block_delta", index: st.blockIndex, delta: { type: "input_json_delta", partial_json: frag } })
                  )
                );
              }
            }
          }
          if (choice?.finish_reason) stopReason = choice.finish_reason;
        }
      },
      flush(controller) {
        stopText(controller);
        for (const st of [...toolBlocks.values()].sort((a, b) => a.blockIndex - b.blockIndex)) {
          controller.enqueue(enc.encode(sseFrame("content_block_stop", { type: "content_block_stop", index: st.blockIndex })));
        }
        const map = { stop: "end_turn", length: "max_tokens", tool_calls: "tool_use", content_filter: "end_turn" };
        const outTokens = usage?.completion_tokens ?? Math.max(1, Math.ceil(chars / 4));
        const inTokens = usage?.prompt_tokens ?? 0;
        controller.enqueue(
          enc.encode(
            sseFrame("message_delta", {
              type: "message_delta",
              delta: { stop_reason: map[stopReason] || "end_turn", stop_sequence: null },
              usage: { input_tokens: inTokens, output_tokens: outTokens },
            })
          )
        );
        controller.enqueue(enc.encode(sseFrame("message_stop", { type: "message_stop" })));
      },
    })
  );
}

// ---------- ستريمنج بصيغة Gemini (alt=sse) ----------

function geminiStreamFromOpenAi(upstream, { modelName }) {
  const decoder = new TextDecoder();
  const enc = new TextEncoder();
  let buffer = "";
  let usage = null;
  let stopReason = "stop";
  let chars = 0;
  const calls = new Map();

  const frame = (obj) => enc.encode(`data: ${JSON.stringify(obj)}\n\n`);

  return upstream.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        let idx;
        while ((idx = buffer.indexOf("\n")) >= 0) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          const line = raw.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          let parsed = null;
          try {
            parsed = JSON.parse(payload);
          } catch {
            continue;
          }
          if (parsed.usage) usage = parsed.usage;
          const choice = parsed.choices?.[0];
          const delta = choice?.delta || {};
          if (typeof delta.content === "string" && delta.content) {
            chars += delta.content.length;
            controller.enqueue(
              frame({
                candidates: [{ content: { parts: [{ text: delta.content }], role: "model" }, index: 0 }],
                modelVersion: modelName,
              })
            );
          }
          if (Array.isArray(delta.tool_calls)) {
            for (const tc of delta.tool_calls) {
              const key = tc.index ?? 0;
              let st = calls.get(key);
              if (!st) {
                st = { name: tc.function?.name || "tool", args: "" };
                calls.set(key, st);
              }
              if (tc.function?.name) st.name = tc.function.name;
              if (tc.function?.arguments) {
                st.args += tc.function.arguments;
                chars += tc.function.arguments.length;
              }
            }
          }
          if (choice?.finish_reason) stopReason = choice.finish_reason;
        }
      },
      flush(controller) {
        const parts = [];
        for (const st of calls.values()) {
          let args = {};
          try {
            args = JSON.parse(st.args || "{}");
          } catch {
            args = {};
          }
          parts.push({ functionCall: { name: st.name, args } });
        }
        if (parts.length) {
          controller.enqueue(
            frame({
              candidates: [{ content: { parts, role: "model" }, finishReason: "STOP", index: 0 }],
              modelVersion: modelName,
            })
          );
        }
        const outTokens = usage?.completion_tokens ?? Math.max(1, Math.ceil(chars / 4));
        controller.enqueue(
          frame({
            candidates: [
              {
                content: { parts: [], role: "model" },
                finishReason: stopReason === "length" ? "MAX_TOKENS" : "STOP",
                index: 0,
              },
            ],
            usageMetadata: {
              promptTokenCount: usage?.prompt_tokens || 0,
              candidatesTokenCount: outTokens,
              totalTokenCount: (usage?.prompt_tokens || 0) + outTokens,
            },
            modelVersion: modelName,
          })
        );
      },
    })
  );
}

const STREAM_HEADERS = { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache", "x-accel-buffering": "no" };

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

  // ---------- Anthropic-compatible: /v1/messages ----------
  if (path === "/v1/messages" && method === "POST") {
    const auth = await authenticate(env, request, url);
    if (auth.error) return anthropicError(auth.error.status || 401, authMessage(auth.error.status));
    let body;
    try {
      body = await request.json();
    } catch {
      return anthropicError(400, "الجسم لازم يكون JSON صالح.");
    }
    const oai = anthropicToOpenAi(body);
    const result = await runChatCompletion(env, auth.user, auth.keyId, oai);
    if (result.status !== 200) return anthropicError(result.status, result.payload?.error?.message || "خطأ في الطلب.");
    if (result.stream) {
      return new Response(anthropicStreamFromOpenAi(result.stream, { modelName: oai.model }), {
        status: 200,
        headers: STREAM_HEADERS,
      });
    }
    return json(openAiToAnthropic(result.payload), 200);
  }

  // ---------- Gemini-compatible: /v1beta/models/{model}:generateContent ----------
  const gem = path.match(/^\/v1(?:beta)?\/models\/([^/:]+):(generateContent|streamGenerateContent)$/);
  if (gem && method === "POST") {
    const auth = await authenticate(env, request, url);
    if (auth.error) return geminiError(auth.error.status || 401, authMessage(auth.error.status));
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const oai = geminiToOpenAi(body, decodeURIComponent(gem[1]));
    if (gem[2] === "streamGenerateContent") oai.stream = true;
    const result = await runChatCompletion(env, auth.user, auth.keyId, oai);
    if (result.status !== 200) return geminiError(result.status, result.payload?.error?.message || "خطأ في الطلب.");
    if (result.stream) {
      return new Response(geminiStreamFromOpenAi(result.stream, { modelName: oai.model }), { status: 200, headers: STREAM_HEADERS });
    }
    return json(openAiToGemini(result.payload), 200);
  }

  return apiError(404, `المسار ${path} غير موجود.`, "invalid_request_error", "not_found");
}
