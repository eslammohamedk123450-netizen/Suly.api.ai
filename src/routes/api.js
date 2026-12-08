import { all, one, run, newId, nowIso } from "../lib/db.js";
import { sha256Hex } from "../lib/auth.js";
import { json, bearer } from "../lib/http.js";
import { cairoDay, usdMicrosToEgp, egpRate } from "../lib/money.js";
import { listModels, getModel, costMicros, isPriced, isFreeNow, getCost, chargeMicros, chargeForTarget, modelChargePrices, providerCostMicros, ensureTargetPricing } from "../lib/models.js";
import { APP_NAME } from "../config.js";
import { callModel, callModelStream, ProviderError } from "../providers/index.js";
import { getIdentity, withIdentity, modelDisplayName, capabilitiesOf } from "../lib/identity.js";
import { cleanStreamChunk, stripInternalMessage } from "../lib/chunks.js";
import {
  detectIdentityClaim,
  detectSelfFactClaim,
  detectFalseCapability,
  detectPersonaDisclosure,
  identityAnswer,
  identityAnswerWithDecline,
  langOf,
  lastUserText,
  withStricterIdentity,
  logIdentityBlock,
} from "../lib/guard.js";
import { apiLimits, takeRateToken, enterFlight, leaveFlight, estimateTokens, freeDailyCap } from "../lib/ratelimit.js";

/** فحص واحد لكل عائلات الحارس: ادعاء مزوّد، معلومة تقنية مخترعة عن النفس، أو نفي قدرة مسجّلة. */
function guardHit(text, caps) {
  const claim = detectIdentityClaim(text);
  if (claim) return { why: "provider", sentence: claim.sentence, decline: false };
  const fact = detectSelfFactClaim(text);
  if (fact) return { why: "build", sentence: fact.sentence, decline: true };
  const cap = detectFalseCapability(text, caps);
  if (cap) return { why: "capability", sentence: cap.sentence, decline: true };
  const persona = detectPersonaDisclosure(text);
  if (persona) return { why: "persona", sentence: persona.sentence, decline: true };
  return null;
}

function errorBody(status, message, type = "invalid_request_error", code = null, param = null, headers = null) {
  const payload = { error: { message, type, code: code || type, param } };
  return headers ? { status, payload, headers } : { status, payload };
}

function apiError(status, message, type = "invalid_request_error", code = null, param = null, headers = null) {
  const e = errorBody(status, message, type, code, param, headers);
  return json(e.payload, e.status, e.headers || {});
}

async function authenticate(env, request, url = null) {
  // المفتاح من الهيدر. استثناء واحد: مسارات Gemini (?key=) لأن مكتبات جوجل الرسمية
  // مابتعرفش تبعت هيدر مفتاح — بنقبل ?key= هناك بس، مش على /v1/chat/completions.
  const geminiKey = url && /^\/v1(beta)?\/models\//.test(new URL(request.url).pathname) ? url.searchParams.get("key") : null;
  const token = bearer(request) || request.headers.get("x-api-key") || request.headers.get("x-goog-api-key") || (geminiKey || "").trim() || null;
  if (!token) return { error: apiError(401, "مفيش مفتاح في الهيدر. ابعت Authorization: Bearer sk-suly-...", "authentication_error", "missing_api_key") };
  const hash = await sha256Hex(token);
  const row = await one(
    env,
    `SELECT k.id AS key_id, k.status AS key_status, k.cap_micros AS key_cap, k.expires_at AS key_expires,
            COALESCE(k.spent_micros,0) AS key_spend,
            u.*
       FROM api_keys k JOIN users u ON u.id = k.user_id
      WHERE k.key_hash = ?`,
    [hash]
  );
  if (!row) return { error: apiError(401, "مفتاح الـ API غير صحيح.", "authentication_error", "invalid_api_key") };
  if (row.key_status === "paused") return { error: apiError(403, "المفتاح ده موقوف مؤقتًا. رجّعه من صفحة المفاتيح أو استخدم مفتاح تاني.", "permission_error", "api_key_paused") };
  if (row.key_status !== "active") return { error: apiError(401, "المفتاح ده متوقف. ولّد مفتاح جديد من لوحتك.", "authentication_error", "api_key_disabled") };
  if (row.key_expires && Date.parse(row.key_expires) <= Date.now()) {
    return { error: apiError(401, "المفتاح ده انتهت مدته. اعمل مفتاح جديد من صفحة المفاتيح.", "authentication_error", "api_key_expired") };
  }
  if (Number(row.key_cap) > 0 && Number(row.key_spend) >= Number(row.key_cap)) {
    // استهلاك السقف مش «محاولات كتير» — ده رصيد مفتاح خلص، فالنوع insufficient_quota
    // عشان مكتبات OpenAI/Anthropic ماتعيدش المحاولة في لوب.
    return { error: apiError(429, "المفتاح ده وصل لسقف استهلاكه. ارفع السقف من صفحة المفاتيح أو اعمل مفتاح جديد.", "insufficient_quota", "key_cap_reached") };
  }
  if (row.status !== "active") return { error: apiError(403, "الحساب موقوف. كلم الدعم.", "permission_error", "account_disabled") };
  // الحساب غير المتأكد مسموح له بالموديل المجاني بس (الفحص في مسار المحادثة).
  // حد الطلبات لكل مفتاح (دلو توكنز في الدقيقة) — 429 مع Retry-After.
  const lim = apiLimits(env);
  const gate = await takeRateToken(env, "k:" + row.key_id, lim.perMinute);
  if (!gate.ok) {
    return {
      error: apiError(
        429,
        "عدد الطلبات على المفتاح ده أكتر من المسموح. استنى شوية وجرّب تاني.",
        "rate_limit_error",
        "rate_limit_exceeded",
        null,
        { "retry-after": String(gate.retryAfter) }
      ),
    };
  }
  return { user: row, keyId: row.key_id };
}

/**
 * الخصم المالي: نيّة مكتوبة الأول، وبعدها خصم + سطر سجل + عدّادات في batch واحد.
 * لو الستريم اتقطع في نص الرد والسياق اتفكّ، النيّة بتفضل في pending_charges
 * وبتتخلّص مع أول طلب جديد — فالفلوس والاستهلاك ما بيسيبوش بعض أبدًا.
 */
async function settleCharge(env, row) {
  const now = nowIso();
  const cost = Number(row.cost_micros) || 0;
  // لو عمود target_id لسه ما اتضافش على القاعدة، بنسجّل الطلب من غيره بدل ما الخصم كله يفشل.
  const build = (withTarget) => {
    const stmts = [
      env.DB.prepare(
        "UPDATE users SET balance_micros = balance_micros - ?, spent_micros = COALESCE(spent_micros,0) + ?, updated_at = ? WHERE id = ? AND balance_micros >= ?"
      ).bind(cost, cost, now, row.user_id, cost),
      withTarget
        ? env.DB.prepare(
            `INSERT OR IGNORE INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, target_id, target_cost_micros, attempts)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(row.id, row.user_id, row.key_id || null, row.day, row.model, row.prompt_tokens, row.completion_tokens, cost, row.status, row.latency_ms, row.created_at, row.target_label || "", row.target_id || null, Number(row.target_cost_micros) || 0, row.attempts || "")
        : env.DB.prepare(
            `INSERT OR IGNORE INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, target_cost_micros, attempts)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(row.id, row.user_id, row.key_id || null, row.day, row.model, row.prompt_tokens, row.completion_tokens, cost, row.status, row.latency_ms, row.created_at, row.target_label || "", Number(row.target_cost_micros) || 0, row.attempts || ""),
    ];
    if (row.key_id) {
      stmts.push(
        env.DB.prepare("UPDATE api_keys SET spent_micros = COALESCE(spent_micros,0) + ?, last_used_at = ? WHERE id = ?").bind(cost, now, row.key_id)
      );
    }
    stmts.push(env.DB.prepare("DELETE FROM pending_charges WHERE id = ?").bind(row.id));
    return stmts;
  };
  let res;
  try {
    res = await env.DB.batch(build(true));
  } catch (err) {
    if (!/target_id/i.test(String((err && err.message) || err))) throw err;
    console.log("charge-retry-without-target-id", row.id);
    res = await env.DB.batch(build(false));
  }
  const debited = Number(res?.[0]?.meta?.changes ?? 0) > 0;
  const ledger = Number(res?.[1]?.meta?.changes ?? 0) > 0;
  return { ok: debited, ledger };
}

async function chargeAndRecord(env, { user, keyId = null, model, promptTokens, completionTokens, cost, status, latency, targetLabel = "", targetId = null, targetCost = 0, attempts = "" }) {
  const row = {
    id: newId("req_"),
    user_id: user.id,
    key_id: keyId || null,
    model,
    prompt_tokens: Number(promptTokens) || 0,
    completion_tokens: Number(completionTokens) || 0,
    cost_micros: Number(cost) || 0,
    day: cairoDay(),
    status,
    latency_ms: Number(latency) || 0,
    target_label: targetLabel || "",
    target_id: targetId || null,
    target_cost_micros: Number(targetCost) || 0,
    attempts: attempts || "",
    created_at: nowIso(),
  };
  try {
    await env.DB.prepare(
      `INSERT INTO pending_charges (id, user_id, key_id, model, prompt_tokens, completion_tokens, cost_micros, day, status, latency_ms, target_label, target_id, target_cost_micros, attempts, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(row.id, row.user_id, row.key_id, row.model, row.prompt_tokens, row.completion_tokens, row.cost_micros, row.day, row.status, row.latency_ms, row.target_label, row.target_id, row.target_cost_micros, row.attempts, row.created_at)
      .run();
  } catch (err) {
    console.log("charge-intent-failed", String((err && err.message) || err).slice(0, 160));
  }
  let out;
  try {
    out = await settleCharge(env, row);
  } catch (err) {
    console.log("charge-settle-failed", String((err && err.message) || err).slice(0, 160));
    out = { ok: false, ledger: false };
  }
  return { ...out, id: row.id, balance: Math.max(0, (Number(user.balance_micros) || 0) - row.cost_micros) };
}

/** بخلّص أي خصومات معلّقة للحساب (ستريم اتقطع، أو D1 وقع في نص الخصم). */
export async function settlePendingCharges(env, userId) {
  let rows = [];
  try {
    rows = await all(env, "SELECT * FROM pending_charges WHERE user_id = ? ORDER BY created_at LIMIT 25", [userId]);
  } catch {
    return 0;
  }
  let done = 0;
  for (const row of rows) {
    try {
      const out = await settleCharge(env, row);
      if (out.ledger || out.ok) done++;
    } catch (err) {
      console.log("pending-charge-failed", row.id, String((err && err.message) || err).slice(0, 120));
    }
  }
  if (done) console.log("pending-charges-settled", userId, done);
  return done;
}

/** المصروف المعلّق (لسه ما اتخصمش من الرصيد) — بيدخل في حساب السقف عشان ما يتخطاش. */
async function pendingSpend(env, { userId, keyId = null }) {
  try {
    const row = keyId
      ? await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS s FROM pending_charges WHERE key_id = ?", [keyId])
      : await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS s FROM pending_charges WHERE user_id = ?", [userId]);
    return Number(row?.s || 0);
  } catch {
    return 0;
  }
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

async function record(env, { userId, keyId = null, model, promptTokens, completionTokens, cost, status, latency, targetLabel = "", targetId = null, targetCost = 0, attempts = "" }) {
  const base = [newId("req_"), userId, keyId, cairoDay(), model, promptTokens, completionTokens, cost, status, latency, nowIso(), targetLabel];
  try {
    await run(
      env,
      `INSERT INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, target_id, target_cost_micros, attempts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...base, targetId || null, Number(targetCost) || 0, attempts]
    );
  } catch (err) {
    if (!/target_id/i.test(String((err && err.message) || err))) throw err;
    await run(
      env,
      `INSERT INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, target_cost_micros, attempts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...base, Number(targetCost) || 0, attempts]
    );
  }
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

function buildOpts(body, env) {
  const ceiling = apiLimits(env).maxOutputTokens;
  const opts = {};
  for (const k of CLIENT_PARAMS) {
    if (body?.[k] !== undefined && body[k] !== null) opts[k] = body[k];
  }
  for (const k of ["max_tokens", "max_completion_tokens"]) {
    if (opts[k] !== undefined) {
      const n = Number(opts[k]);
      // سقف إخراج: الطلب بيتقصّر على أقصى حد مسموح، مش بيترفض.
      opts[k] = Number.isFinite(n) && n > 0 ? Math.min(Math.max(Math.floor(n), MIN_MAX_TOKENS), ceiling) : MIN_MAX_TOKENS;
    }
  }
  return opts;
}

function estimatePromptTokens(messages) {
  try {
    return estimateTokens(JSON.stringify(messages || []));
  } catch {
    return 1;
  }
}

/**
 * توكنز الباراميترز اللي بتتبعت للمزوّد جنب الرسائل (تعريفات الأدوات وأي حقل كبير).
 * من غيرها الطلب بحجم ١٠٠ كيلوبايت في tools بيتحسب كأنه رسالة قصيرة،
 * فالميزانية المتوقعة تطلع صغيرة والتكلفة الحقيقية على الشركة.
 */
function estimateExtraTokens(opts) {
  let extra = "";
  try {
    if (opts && opts.tools) extra += JSON.stringify(opts.tools);
    if (opts && opts.tool_choice && typeof opts.tool_choice === "object") extra += JSON.stringify(opts.tool_choice);
    if (opts && opts.response_format) extra += JSON.stringify(opts.response_format);
  } catch {
    return 0;
  }
  return extra ? estimateTokens(extra) : 0;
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
export function streamThrough(env, { user, keyId, model, upstream, target = null, targetLabel, messages, costRow = null, onSettled = null }) {
  const decoder = new TextDecoder();
  let buffer = "";
  let chars = 0;
  let usage = null;
  const started = Date.now();
  let settled = false;
  // حارس الهوية في الستريم: بنمسك النص لحد ما تبان جملة كاملة، نفحصها، وبعدين نبعت.
  const enc = new TextEncoder();
  const question = lastUserText(messages);
  const displayName = modelDisplayName(model);
  const caps = capabilitiesOf(model);
  let held = "";
  let blocked = false;
  let fixSent = false;
  const chunkId = "chatcmpl-" + newId("");
  const frame = (obj) => enc.encode(`data: ${JSON.stringify(obj)}\n\n`);
  const emitText = (controller, text) =>
    controller.enqueue(
      frame({
        id: chunkId,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: model.name,
        choices: [{ index: 0, delta: { content: text }, finish_reason: null }],
      })
    );
  const emitFix = (controller) => {
    if (fixSent) return;
    fixSent = true;
    emitText(controller, identityAnswer(displayName, langOf(question)));
  };
  const emitDecline = (controller) => {
    if (fixSent) return;
    fixSent = true;
    emitText(controller, identityAnswerWithDecline(displayName, langOf(question)));
  };

  // الخصم بيحصل مرة واحدة بس: سواء الستريم خلص (flush) أو العميل قطع الاتصال (cancel).
  async function settle() {
    if (settled) return { promptTokens: 0, completionTokens: 0, cost: 0, balance: Number(user.balance_micros) || 0 };
    settled = true;
    const promptTokens = usage?.prompt_tokens ?? estimatePromptTokens(messages);
    const completionTokens = usage?.completion_tokens ?? Math.max(1, Math.ceil(chars / 4));
    const cost = chargeForTarget(model, target, costRow, promptTokens, completionTokens) || 0;
    const targetCost = providerCostMicros(costRow, promptTokens, completionTokens);
    try {
      if (onSettled) {
        try {
          onSettled();
        } catch {}
      }
      const out = await chargeAndRecord(env, {
        user,
        keyId,
        model: model.name,
        promptTokens,
        completionTokens,
        cost,
        status: 200,
        latency: Date.now() - started,
        targetLabel,
        targetId: target?.id || null,
        targetCost,
      });
      return { promptTokens, completionTokens, cost, balance: out.balance };
    } catch (err) {
      console.log("stream-settle-failed", String(err && err.message ? err.message : err).slice(0, 200));
      return { promptTokens, completionTokens, cost, balance: Math.max(0, (Number(user.balance_micros) || 0) - cost) };
    }
  }

  return upstream.pipeThrough(
    new TransformStream({
      async transform(chunk, controller) {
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
          // اسم الموديل اللي العميل طلبه هو اللي بيرجع في كل chunk — مش اسم المزوّد.
          if (parsed && typeof parsed === "object") parsed.model = model.name;
          if (parsed.usage) usage = parsed.usage;
          const delta = parsed.choices?.[0]?.delta;
          if (delta && typeof delta.content === "string" && delta.content) {
            chars += delta.content.length;
            if (!blocked) {
              held += delta.content;
              // بنبعت عند أول علامة نهاية جملة، أو لو النص اتأخر أكتر من ٢٤٠ حرف.
              if (/[.!?؟\n]\s*$/.test(held) || held.length >= 240) {
                const hit = guardHit(held, caps);
                if (hit) {
                  blocked = true;
                  await logIdentityBlock(env, {
                    userId: user.id,
                    keyId,
                    model: model.name,
                    surface: "stream",
                    question,
                    snippet: `${hit.why}: ${hit.sentence}`,
                    action: "replaced",
                  });
                  if (hit.decline) emitDecline(controller);
                  else emitFix(controller);
                } else {
                  emitText(controller, held);
                }
                held = "";
              }
            }
            delete delta.content;
          }
          if (Array.isArray(delta?.tool_calls)) {
            for (const tc of delta.tool_calls) chars += String(tc?.function?.arguments || "").length;
          }
          // بنبعت chunk نضيف بحقول معروفة بس: أي reasoning/thinking جاي من المزوّد بيتشال هنا.
          const clean = cleanStreamChunk(parsed, model.name);
          if (clean) controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(clean)}\n\n`));
        }
      },
      async flush(controller) {
        // اللي فضل محبوس لازم يتحسب قبل ما نقفل الستريم.
        if (held.trim() && !blocked) {
          const hit = guardHit(held, caps);
          if (hit) {
            blocked = true;
            await logIdentityBlock(env, {
              userId: user.id,
              keyId,
              model: model.name,
              surface: "stream",
              question,
              snippet: `${hit.why}: ${hit.sentence}`,
              action: "replaced",
            });
            if (hit.decline) emitDecline(controller);
            else emitFix(controller);
          } else {
            emitText(controller, held);
          }
        }
        held = "";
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
            const tailHit = blocked ? null : guardHit(content, caps);
            if (tailHit) {
              blocked = true;
              await logIdentityBlock(env, {
                userId: user.id,
                keyId,
                model: model.name,
                surface: "stream",
                question,
                snippet: `${tailHit.why}: ${tailHit.sentence}`,
                action: "replaced",
              });
              if (tailHit.decline) emitDecline(controller);
            }
            if (blocked) emitFix(controller);
            const delta = blocked ? { role: "assistant" } : { role: "assistant", content };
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
  // هيكل أسعار البيع لكل نموذج بيتظبط من هنا أول مرة (من غير أي صلاحيات D1 من برّه).
  try {
    await ensureTargetPricing(env);
  } catch {}
  // أي خصم معلّق من ستريم اتقطع بيتخلّص هنا الأول، عشان الحساب يبقى مطابق للسجل.
  try {
    await settlePendingCharges(env, user.id);
  } catch {}
  // الاسم لازم يكون نص: غير كده بنقول 400 واضحة بدل 404 بتقول «الموديل غير متاح» وتعيد الاسم زي ما هو.
  const rawModel = body?.model;
  if (rawModel === undefined || rawModel === null || rawModel === "") {
    return errorBody(400, "لازم تحدد اسم الموديل في حقل model.", "invalid_request_error", "missing_model", "model");
  }
  if (typeof rawModel !== "string") {
    return errorBody(400, "حقل model لازم يكون نص فيه اسم الموديل.", "invalid_request_error", "invalid_model", "model");
  }
  const modelName = rawModel.trim();
  const shownName = modelName.length > 64 ? modelName.slice(0, 64) + "…" : modelName;
  const model = await getModel(env, modelName);
  if (!model || !model.enabled) {
    const names = (await listModels(env)).map((m) => m.name).join(", ");
    return errorBody(404, `الموديل ${shownName} غير متاح. المتاح: ${names}`, "invalid_request_error", "model_not_found", "model");
  }
  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    return errorBody(400, "حقل messages لازم يكون قائمة فيها رسالة واحدة على الأقل.", "invalid_request_error", "invalid_messages", "messages");
  }

  // سياسة الموديل المجاني: مجاني يعني مجاني — مش بيتحاسب ولا بيتوقف بسقف الرصيد ولا الحد اليومي
  // ولا سقف المفتاح، وبيفضل خاضع لحد الطلبات وحد طول الطلب. أي موديل مدفوع بيتحاسب عادي.
  const freeNow = isFreeNow(model);
  // أي موديل — مجاني أو مدفوع — محتاج بريد متأكد. المجاني بيفتح مفتاح على طول،
  // بس أول ما يتكلم لازم الإيميل يكون اتأكد، وإلا أي حد يعمل حسابات وهمية ويضرب السيرفر.
  if (!user.email_verified_at) {
    return errorBody(403, "الحساب لسه مش متأكد. أكد بريدك من الموقع الأول وبعدين استخدم المفتاح.", "permission_error", "email_not_verified");
  }
  // سقف يومي للمستخدم على الموديل المجاني — بيتظبط من اللوحة.
  if (freeNow) {
    const cap = await freeDailyCap(env);
    const gate = await takeRateToken(env, "freeday:" + user.id, cap, 86400);
    if (!gate.ok) {
      return errorBody(
        429,
        `وصلت للسقف اليومي (${cap} طلب) على الموديل المجاني. جرّب تاني بكرة.`,
        "insufficient_quota",
        "daily_cap_reached",
        null,
        { "retry-after": String(gate.retryAfter) }
      );
    }
  }
  if (!freeNow && user.balance_micros <= 0) {
    return errorBody(402, "الرصيد خلص. اشحن رصيدك من صفحة الرصيد والشحن.", "insufficient_quota", "insufficient_balance");
  }
  const lim = apiLimits(env);
  // سقف المفتاح ومدته بيتفرضوا هنا كمان مش في الصفحة بس
  let keyBudget = null;
  if (keyId) {
    const keyRow = await one(env, "SELECT status, cap_micros, expires_at FROM api_keys WHERE id = ?", [keyId]);
    if (keyRow) {
      if (keyRow.status === "paused") {
        return errorBody(403, "المفتاح ده موقوف مؤقتًا. رجّعه من صفحة المفاتيح أو استخدم مفتاح تاني.", "permission_error", "api_key_paused");
      }
      if (keyRow.status !== "active") {
        return errorBody(401, "المفتاح ده متوقف.", "authentication_error", "api_key_disabled");
      }
      if (keyRow.expires_at && Date.parse(keyRow.expires_at) <= Date.now()) {
        return errorBody(401, "المفتاح ده انتهت مدته. اعمل مفتاح جديد من صفحة المفاتيح.", "authentication_error", "api_key_expired");
      }
      if (!freeNow && Number(keyRow.cap_micros) > 0) {
        const ks = await one(env, "SELECT COALESCE(spent_micros,0) AS spend FROM api_keys WHERE id = ?", [keyId]);
        const pend = await pendingSpend(env, { userId: user.id, keyId });
        const spent = Number(ks?.spend || 0) + pend;
        keyBudget = Math.max(0, Number(keyRow.cap_micros) - spent);
        if (spent >= Number(keyRow.cap_micros)) {
          return errorBody(429, "المفتاح ده وصل لسقف استهلاكه. ارفع السقف من صفحة المفاتيح أو اعمل مفتاح جديد.", "insufficient_quota", "key_cap_reached");
        }
      }
    }
  }
  const spentToday = await todaySpend(env, user.id);
  if (!freeNow && user.daily_cap_micros > 0 && spentToday >= user.daily_cap_micros) {
    return errorBody(429, "وصلت للحد اليومي. جرّب تاني بكرة أو اطلب رفع الحد.", "insufficient_quota", "daily_cap_reached");
  }

  const opts = buildOpts(body, env);
  // الموديل المجاني: سقف إخراج أصغر — مجاني للمستخدم مش مجاني علينا.
  if (freeNow && Number.isFinite(Number(opts.max_tokens))) {
    opts.max_tokens = Math.min(Number(opts.max_tokens), 2048);
  }
  const identity = await getIdentity(env);
  const hasTools = Array.isArray(opts.tools) && opts.tools.length > 0;
  const displayName = modelDisplayName(model);
  const caps = capabilitiesOf(model);
  const messages = withIdentity(body.messages, { identity, modelName: displayName, capabilities: caps, hasTools });

  // طول الطلب: بنرفض قبل ما نكلم المزوّد، مش بعده. تعريفات الأدوات بتتحسب جوّه الطلب
  // لأنها بتتبعت للمزوّد وبتتكلف توكنز داخلة زي الرسائل بالظبط.
  const promptTokens = estimatePromptTokens(messages) + estimateExtraTokens(opts);
  if (promptTokens > lim.promptTokenCap) {
    return errorBody(
      400,
      `الطلب أطول من الحد المسموح (${lim.promptTokenCap} توكن تقديري). اختصر الطلب أو قسّمه على أكتر من طلب.`,
      "invalid_request_error",
      "prompt_too_long",
      "messages"
    );
  }

  // تجربة النماذج من الموقع (من غير مفتاح): حد طلبات على الحساب نفسه.
  const flightKey = keyId ? "k:" + keyId : "u:" + user.id;
  if (!keyId) {
    const gate = await takeRateToken(env, "u:" + user.id, lim.perMinute);
    if (!gate.ok) {
      return errorBody(429, "عدد الطلبات كتير. استنى شوية وجرّب تاني.", "rate_limit_error", "rate_limit_exceeded", null, {
        "retry-after": String(gate.retryAfter),
      });
    }
  }
  const flights = enterFlight(flightKey);
  if (flights > lim.inflight) {
    leaveFlight(flightKey);
    // طابور بدل رفض: بنستنى دورنا لحد ١٢ ثانية. 429 للمستخدم أسوأ من انتظار قصير.
    const deadline = Date.now() + 12000;
    let got = false;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 150));
      if (enterFlight(flightKey) <= lim.inflight) {
        got = true;
        break;
      }
      leaveFlight(flightKey);
    }
    if (!got) {
      return errorBody(429, "الخدمة مشغولة دلوقتي. جرّب تاني بعد لحظة.", "rate_limit_error", "too_many_concurrent_requests", null, {
        "retry-after": "2",
      });
    }
  }

  // سعر الطلب = سعر الهدف اللي بيرد فعلًا، ومحدود بسعر الموديل المنشور.
  // فحص الميزانية تحت بيستخدم أقصى سعر ممكن يتخصم للموديل ده، فمفيش طلب بيعدي ويتخصم أكتر من ميزانيته.
  const chargePrices = await modelChargePrices(env, model);

  // سقف المخرجات = أقل ميزانية من الرصيد والحد اليومي وسقف المفتاح.
  // budgetLeft بيفضل متاح بعد البلوك عشان إعادة المحاولة (رد فاضي) ما تتجاوزش نفس الميزانية.
  let budgetLeft = null;
  {
    const rate = egpRate();
    let budget = freeNow ? Number.MAX_SAFE_INTEGER : Number(user.balance_micros) || 0;
    if (Number(user.daily_cap_micros) > 0) budget = Math.min(budget, Math.max(0, Number(user.daily_cap_micros) - spentToday));
    if (keyBudget !== null) budget = Math.min(budget, keyBudget);
    const inCost = Math.ceil((promptTokens * (Number(chargePrices.in) || 0)) / rate);
    const left = budget - inCost;
    budgetLeft = left;
    if (left <= 0) {
      return errorBody(402, "الرصيد مش كافي للطلب ده. اشحن رصيدك أو اختصر الطلب.", "insufficient_quota", "insufficient_balance");
    }
    // بنقارن (المصروف + التكلفة المتوقعة) بالسقف قبل الإرسال، وبنحدد max_tokens باللي فاضل.
    const affordable = affordableTokens(left, chargePrices.out, rate);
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
    // حجز مسبق: أسوأ حالة = تكلفة الطلب + أقصى إخراج مسموح. لو الرصيد مايغطيهاش، بنرفض قبل ما نكلم المزوّد.
    if (!freeNow) {
      const outCost = Math.ceil((Number(opts.max_tokens || 0) * (Number(chargePrices.out) || 0)) / rate);
      if (inCost + outCost > budget) {
        return errorBody(402, "الرصيد مش كافي لتغطية الطلب ده بأقصى رد ممكن. اشحن رصيدك أو قلّل max_tokens.", "insufficient_quota", "insufficient_balance");
      }
    }
  }

  // سعر الطلب = سعر الهدف اللي بيرد فعلًا، ومحدود بسعر الموديل المنشور.
  // فحص الميزانية فوق بيستخدم أقصى سعر ممكن يتخصم للموديل ده، فمفيش طلب بيعدي ويتخصم أكتر من ميزانيته.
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
      leaveFlight(flightKey);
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
        target: streamOut.target || null,
        targetLabel: streamOut.target?.label || "",
        messages,
        costRow: await getCost(env, streamOut.target?.provider_id, streamOut.target?.upstream),
        onSettled: () => leaveFlight(flightKey),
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

  // موديلات التفكير: لو max_tokens صغير خلص كله على التفكير، المحتوى بيرجع فاضي.
  // بنعيد المحاولة مرة واحدة بحد أكبر بدل ما نرجع للمستخدم رد فاضي أو خطأ.
  if (!String(out.text || "").trim() && !out.tool_calls && out.finish_reason === "length" && !opts.__retriedEmpty) {
    // السقف نفسه بتاع أي طلب: إعادة المحاولة مش بتفتح باب لعدد توكنز أكبر من المسموح.
    const ceiling = apiLimits(env).maxOutputTokens;
    const bumped = Math.min(ceiling, Math.max(1024, Math.ceil((Number(opts.max_tokens ?? opts.max_completion_tokens) || 0) * 4)));
    // وميزانية الطلب بتتحسب تاني: لو الزيادة مش متغطية بالرصيد، مفيش إعادة محاولة.
    const retryOutCost = freeNow ? 0 : Math.ceil((bumped * (Number(chargePrices.out) || 0)) / egpRate());
    const retryFits = freeNow || budgetLeft === null || retryOutCost <= budgetLeft;
    if (retryFits) {
      try {
        const retryOpts = { ...opts, max_tokens: bumped, __retriedEmpty: true };
        delete retryOpts.max_completion_tokens;
        out = await callModel(env, model, messages, retryOpts);
        console.log("empty-retry", JSON.stringify({ model: model.name, bumped }));
      } catch (e) {
        console.log("empty-retry-failed", String(e?.message || e).slice(0, 160));
      }
    } else {
      console.log("empty-retry-skipped-budget", JSON.stringify({ model: model.name, bumped, retryOutCost, budgetLeft }));
    }
  }

  // لو لسه فاضي: رد فاضي بـ200 مش مفيد لحد — بنرجع خطأ واضح بدل ما نخصم على لا شيء.
  if (!String(out.text || "").trim() && !out.tool_calls && out.finish_reason === "length") {
    leaveFlight(flightKey);
    await record(env, {
      userId: user.id,
      keyId,
      model: model.name,
      promptTokens: 0,
      completionTokens: 0,
      cost: 0,
      status: 400,
      latency: Date.now() - started,
      attempts: JSON.stringify(out.attempts || []),
    });
    return errorBody(
      400,
      "الموديل صرف كل حد التوكنز على التفكير الداخلي قبل ما يكتب رد. زوّد max_tokens (جرّب 1024 أو أكتر) وجرّب تاني.",
      "invalid_request_error",
      "empty_completion"
    );
  }

  // حارس الهوية: ادعاء مزوّد، أو معلومة تقنية مخترعة عن النفس (مفتوح/مقفول، أوزان، ترخيص...)،
  // أو نفي قدرة مسجّلة فعلاً. بنعيد مرة واحدة بتعليمات أشد، وبعدها بنستبدل برد قصير. الطول العادي مش مشكلة.
  if (!out.tool_calls && String(out.text || "").trim()) {
    const question = lastUserText(messages);
    const first = guardHit(out.text, caps);
    if (first) {
      const firstP = Number(out.prompt_tokens) || 0;
      const firstC = Number(out.completion_tokens) || 0;
      let action = "replaced";
      let second = null;
      try {
        second = await callModel(env, model, withStricterIdentity(messages, displayName, first.why), opts);
      } catch (e) {
        console.log("identity-retry-failed", String((e && e.message) || e).slice(0, 160));
      }
      const secondOk = second && !second.tool_calls && String(second.text || "").trim() && !guardHit(second.text, caps);
      if (secondOk) {
        action = "regenerated";
        out = {
          ...second,
          prompt_tokens: firstP + (Number(second.prompt_tokens) || 0),
          completion_tokens: firstC + (Number(second.completion_tokens) || 0),
        };
      } else {
        const answer = first.decline
          ? identityAnswerWithDecline(displayName, langOf(question))
          : identityAnswer(displayName, langOf(question));
        out = {
          ...out,
          text: answer,
          tool_calls: null,
          finish_reason: "stop",
          prompt_tokens: firstP + (Number(second?.prompt_tokens) || 0),
          completion_tokens: firstC + (Number(second?.completion_tokens) || 0),
        };
      }
      await logIdentityBlock(env, {
        userId: user.id,
        keyId,
        model: model.name,
        surface: "api",
        question,
        snippet: `${first.why}: ${first.sentence}`,
        action,
      });
    }
  }

  const latency = Date.now() - started;
  const costRow = await getCost(env, out.target?.provider_id, out.target?.upstream);
  const cost = chargeForTarget(model, out.target || null, costRow, out.prompt_tokens, out.completion_tokens) || 0;

  leaveFlight(flightKey);
  const charged = await chargeAndRecord(env, {
    user,
    keyId,
    model: model.name,
    promptTokens: out.prompt_tokens,
    completionTokens: out.completion_tokens,
    cost,
    status: 200,
    latency,
    targetLabel: out.target?.label || "",
    targetId: out.target?.id || null,
    targetCost: providerCostMicros(costRow, out.prompt_tokens, out.completion_tokens),
    attempts: JSON.stringify(out.attempts || []),
  });
  if (!charged.ok) {
    // الخصم ماتمّش (الرصيد مبقاش يغطي التكلفة الفعلية): الطلب ده مش بيتقدّم ببلاش.
    return errorBody(402, "الرصيد مش كافي لتغطية الطلب ده. اشحن رصيدك وجرّب تاني.", "insufficient_quota", "insufficient_balance");
  }
  const newBalance = charged.balance;

  // نفس التنضيف في المسار غير المتدفق: content و tool_calls بس.
  const message = stripInternalMessage({ role: "assistant", content: out.text || (out.tool_calls ? null : ""), tool_calls: out.tool_calls });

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

function anthropicError(status, message, type = "invalid_request_error", headers = {}) {
  const map = { 401: "authentication_error", 403: "permission_error", 404: "not_found_error", 413: "invalid_request_error", 429: "rate_limit_error", 402: "insufficient_quota" };
  return json({ type: "error", error: { type: map[status] || type, message } }, status, headers);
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

function geminiError(status, message, headers = {}) {
  const map = { 400: "INVALID_ARGUMENT", 401: "UNAUTHENTICATED", 403: "PERMISSION_DENIED", 404: "NOT_FOUND", 413: "INVALID_ARGUMENT", 429: "RESOURCE_EXHAUSTED", 402: "RESOURCE_EXHAUSTED", 502: "INTERNAL" };
  return json({ error: { code: status, message, status: map[status] || "INTERNAL" } }, status, headers);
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

/** قراءة الجسم مع حد للحجم: 413 لو أكبر من الحد، ومش بنقرا الستريم كله في الذاكرة. */
async function readJsonBody(request, env) {
  const max = apiLimits(env).maxBodyBytes;
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared && declared > max) return { tooLarge: true };
  let text = "";
  try {
    text = await request.text();
  } catch {
    return { invalid: true };
  }
  // كل حرف في الـUTF-8 بيتحوّل لحد 4 بايت، فبنقارن بالحجم الفعلي مش بعدد الحروف.
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > max) return { tooLarge: true };
  if (!text.trim()) return { empty: true };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { invalid: true };
  }
}

function bodyError(env, read, { anthropic = false, gemini = false } = {}) {
  const max = apiLimits(env).maxBodyBytes;
  const tooBig = `الطلب أكبر من الحد المسموح (${Math.floor(max / 1000)} كيلوبايت). اختصره أو قسّمه.`;
  if (read.tooLarge) {
    if (anthropic) return anthropicError(413, tooBig);
    if (gemini) return geminiError(413, tooBig);
    return apiError(413, tooBig, "invalid_request_error", "payload_too_large");
  }
  if (anthropic) return anthropicError(400, "الجسم لازم يكون JSON صالح.");
  if (gemini) return geminiError(400, "الجسم لازم يكون JSON صالح.");
  return apiError(400, "الجسم لازم يكون JSON صالح.", "invalid_request_error", "invalid_json");
}

export async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  // HEAD بيتصرف زي GET (الـSDK بيستعملها للفحص) من غير جسم.
  const isHead = method === "HEAD";
  const readMethod = isHead ? "GET" : method;

  if (path === "/v1/models" && readMethod === "GET") {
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

  // قائمة الموديلات بصيغة Gemini — المكتبات الرسمية بتسألها الأول قبل أي طلب.
  if ((path === "/v1beta/models" || path === "/v1/models" && url.searchParams.get("alt") === "gemini") && readMethod === "GET") {
    const auth = await authenticate(env, request);
    if (auth.error) return geminiError(auth.error.status || 401, authMessage(auth.error.status));
    const list = await listModels(env);
    return json({
      models: list.map((m) => ({
        name: "models/" + m.name,
        displayName: m.label || m.name,
        description: m.description || "",
        supportedGenerationMethods: ["generateContent", "streamGenerateContent"],
      })),
    });
  }

  if (path === "/v1/me" && readMethod === "GET") {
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

    const read = await readJsonBody(request, env);
    if (!read.body) return bodyError(env, read);

    const result = await runChatCompletion(env, auth.user, auth.keyId, read.body);
    if (result.stream) return new Response(result.stream, { status: result.status, headers: result.headers });
    return json(result.payload, result.status, result.headers || {});
  }

  // ---------- Anthropic-compatible: /v1/messages ----------
  if (path === "/v1/messages" && method === "POST") {
    const auth = await authenticate(env, request, url);
    if (auth.error) return anthropicError(auth.error.status || 401, authMessage(auth.error.status));
    const read = await readJsonBody(request, env);
    if (!read.body) return bodyError(env, read, { anthropic: true });
    const oai = anthropicToOpenAi(read.body);
    const result = await runChatCompletion(env, auth.user, auth.keyId, oai);
    if (result.status !== 200) {
      return anthropicError(result.status, result.payload?.error?.message || "خطأ في الطلب.", "invalid_request_error", result.headers || {});
    }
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
    const read = await readJsonBody(request, env);
    if (!read.body && read.tooLarge) return bodyError(env, read, { gemini: true });
    const oai = geminiToOpenAi(read.body || {}, decodeURIComponent(gem[1]));
    if (gem[2] === "streamGenerateContent") oai.stream = true;
    const result = await runChatCompletion(env, auth.user, auth.keyId, oai);
    if (result.status !== 200) {
      return geminiError(result.status, result.payload?.error?.message || "خطأ في الطلب.", result.headers || {});
    }
    if (result.stream) {
      return new Response(geminiStreamFromOpenAi(result.stream, { modelName: oai.model }), { status: 200, headers: STREAM_HEADERS });
    }
    return json(openAiToGemini(result.payload), 200);
  }

  return apiError(404, `المسار ${path} غير موجود.`, "invalid_request_error", "not_found");
}
