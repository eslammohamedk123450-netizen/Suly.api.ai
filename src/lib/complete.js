// تنفيذ طلب موديل لحساب مستخدم — بيستخدمه الـ API والـ playground.
import { one, run, newId, nowIso } from "./db.js";
import { cairoDay, egpRate } from "./money.js";
import { apiLimits, estimateTokens } from "./ratelimit.js";
import { costMicros, isPriced, getCost, chargeForTarget, modelChargePrices, providerCostMicros, ensureTargetPricing } from "./models.js";
import { getIdentity, withIdentity, modelDisplayName } from "./identity.js";
import { callModel, ProviderError } from "../providers/index.js";

export async function userTodaySpend(env, userId) {
  const row = await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS spend FROM requests WHERE user_id = ? AND day = ?", [
    userId,
    cairoDay(),
  ]);
  return row?.spend || 0;
}

export async function recordRequest(env, { userId, keyId = null, model, promptTokens, completionTokens, cost, status, latency, targetLabel = "", targetId = null, targetCost = 0, attempts = "" }) {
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

/** يرجع { ok:true, text, prompt_tokens, completion_tokens, cost, balance } أو { ok:false, status, message }. */
export async function completeForUser(env, user, model, messages, { keyId = null } = {}) {
  try {
    await ensureTargetPricing(env);
  } catch {}
  if (user.balance_micros <= 0) return { ok: false, status: 402, message: "الرصيد خلص. اشحن رصيدك من صفحة الرصيد والشحن." };
  const spentToday = await userTodaySpend(env, user.id);
  if (user.daily_cap_micros > 0 && spentToday >= user.daily_cap_micros) {
    return { ok: false, status: 429, message: "وصلت للحد اليومي. جرّب تاني بكرة." };
  }

  // سقف تكلفة الطلب الواحد قبل ما نكلم المزوّد: تقدير التوكنز الداخلة + أقصى خارج ممكن.
  // (الرصيد بيتقص لصفر كحد أدنى، فلو الطلب أغلى من الرصيد الفرق بيتحمّله سولي.)
  const lim = apiLimits(env);
  const rate = egpRate() || 58;
  let promptTokens = 1;
  try {
    promptTokens = estimateTokens(JSON.stringify(messages || []));
  } catch {}
  // نفس أسعار الخصم اللي هتتحسب بعد الرد: سعر الهدف اللي بيرد، بسقف سعر الموديل المنشور.
  const chargePrices = await modelChargePrices(env, model);
  const priceIn = Number(chargePrices.in) || 0;
  const priceOut = Number(chargePrices.out) || 0;
  const budget = Math.max(0, Number(user.balance_micros) || 0);
  const inCost = Math.ceil((promptTokens * priceIn) / rate);
  if (inCost >= budget) {
    return { ok: false, status: 402, message: "الرصيد مش كافي للطلب ده. اشحن رصيدك أو اختصر الطلب." };
  }
  let maxTokens = lim.maxOutputTokens;
  if (priceOut > 0) {
    const affordable = Math.floor(((budget - inCost) * rate) / priceOut);
    maxTokens = Math.min(maxTokens, Math.max(0, affordable));
    if (maxTokens < 1) {
      return { ok: false, status: 402, message: "الرصيد مش كافي لأي رد على الطلب ده. اشحن رصيدك الأول." };
    }
  }
  const opts = { max_tokens: maxTokens };
  const started = Date.now();
  let out;
  try {
    const identity = await getIdentity(env);
    const withId = withIdentity(messages, { identity, modelName: modelDisplayName(model), hasTools: false });
    out = await callModel(env, model, withId, opts);
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : 502;
    await recordRequest(env, { userId: user.id, keyId, model: model.name, promptTokens: 0, completionTokens: 0, cost: 0, status, latency: Date.now() - started, attempts: JSON.stringify(e?.attempts || []) });
    return { ok: false, status, message: e instanceof ProviderError ? e.message : "خطأ غير متوقع عند تنفيذ الطلب." };
  }
  const latency = Date.now() - started;
  const costRow = await getCost(env, out.target?.provider_id, out.target?.upstream);
  const cost = chargeForTarget(model, out.target || null, costRow, out.prompt_tokens, out.completion_tokens) || 0;
  const targetCost = providerCostMicros(costRow, out.prompt_tokens, out.completion_tokens);
  // خصم ذرّي: الجملة دي هي اللي بتقرر الرصيد، مش لقطة قديمة من الذاكرة —
  // فطلبات متوازية ما بتخصمش من نفس الرصيد، والرصيد ما ينزلش تحت الصفر.
  await run(
    env,
    "UPDATE users SET balance_micros = MAX(0, balance_micros - ?), spent_micros = COALESCE(spent_micros, 0) + ?, updated_at = ? WHERE id = ?",
    [cost, cost, nowIso(), user.id]
  );
  const after = await one(env, "SELECT balance_micros FROM users WHERE id = ?", [user.id]);
  const newBalance = Number(after?.balance_micros) || 0;
  if (keyId) await run(env, "UPDATE api_keys SET last_used_at = ? WHERE id = ?", [nowIso(), keyId]);
  await recordRequest(env, {
    userId: user.id,
    keyId,
    model: model.name,
    promptTokens: out.prompt_tokens,
    completionTokens: out.completion_tokens,
    cost,
    status: 200,
    latency,
    targetLabel: out.target?.label || "",
    targetId: out.target?.id || null,
    targetCost,
    attempts: JSON.stringify(out.attempts || []),
  });
  return { ok: true, text: out.text, prompt_tokens: out.prompt_tokens, completion_tokens: out.completion_tokens, cost, balance: newBalance };
}
