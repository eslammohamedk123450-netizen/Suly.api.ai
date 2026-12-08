// تنفيذ طلب موديل لحساب مستخدم — بيستخدمه الـ API والـ playground.
import { one, run, newId, nowIso } from "./db.js";
import { cairoDay } from "./money.js";
import { costMicros, isPriced, getCost, chargeMicros, providerCostMicros } from "./models.js";
import { getIdentity, withIdentity, modelDisplayName } from "./identity.js";
import { callModel, ProviderError } from "../providers/index.js";

export async function userTodaySpend(env, userId) {
  const row = await one(env, "SELECT COALESCE(SUM(cost_micros),0) AS spend FROM requests WHERE user_id = ? AND day = ?", [
    userId,
    cairoDay(),
  ]);
  return row?.spend || 0;
}

export async function recordRequest(env, { userId, keyId = null, model, promptTokens, completionTokens, cost, status, latency, targetLabel = "", targetCost = 0, attempts = "" }) {
  await run(
    env,
    `INSERT INTO requests (id, user_id, key_id, day, model, prompt_tokens, completion_tokens, cost_micros, status, latency_ms, created_at, target_label, target_cost_micros, attempts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId("req_"), userId, keyId, cairoDay(), model, promptTokens, completionTokens, cost, status, latency, nowIso(), targetLabel, Number(targetCost) || 0, attempts]
  );
}

/** يرجع { ok:true, text, prompt_tokens, completion_tokens, cost, balance } أو { ok:false, status, message }. */
export async function completeForUser(env, user, model, messages, { keyId = null } = {}) {
  if (user.balance_micros <= 0) return { ok: false, status: 402, message: "الرصيد خلص. اشحن رصيدك من صفحة الرصيد والشحن." };
  const spentToday = await userTodaySpend(env, user.id);
  if (user.daily_cap_micros > 0 && spentToday >= user.daily_cap_micros) {
    return { ok: false, status: 429, message: "وصلت للحد اليومي. جرّب تاني بكرة." };
  }
  const started = Date.now();
  let out;
  try {
    const identity = await getIdentity(env);
    const withId = withIdentity(messages, { identity, modelName: modelDisplayName(model), hasTools: false });
    out = await callModel(env, model, withId);
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : 502;
    await recordRequest(env, { userId: user.id, keyId, model: model.name, promptTokens: 0, completionTokens: 0, cost: 0, status, latency: Date.now() - started, attempts: JSON.stringify(e?.attempts || []) });
    return { ok: false, status, message: e instanceof ProviderError ? e.message : "خطأ غير متوقع عند تنفيذ الطلب." };
  }
  const latency = Date.now() - started;
  const costRow = await getCost(env, out.target?.provider_id, out.target?.upstream);
  const cost = chargeMicros(model, costRow, out.prompt_tokens, out.completion_tokens) || 0;
  const targetCost = providerCostMicros(costRow, out.prompt_tokens, out.completion_tokens);
  const newBalance = Math.max(0, user.balance_micros - cost);
  await run(env, "UPDATE users SET balance_micros = ?, updated_at = ? WHERE id = ?", [newBalance, nowIso(), user.id]);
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
    targetCost,
    attempts: JSON.stringify(out.attempts || []),
  });
  return { ok: true, text: out.text, prompt_tokens: out.prompt_tokens, completion_tokens: out.completion_tokens, cost, balance: newBalance };
}
