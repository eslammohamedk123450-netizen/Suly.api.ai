// فحص صحة المزوّدين: طلبات GET بس — قائمة الموديلات (discovery) والرصيد لو المزوّد عنده endpoint.
// مفيش أي chat/completions هنا، يعني صفر توكنز وصفر تكلفة.
import { all, run, newId, nowIso } from "./db.js";
import { activeProviderKey } from "./routing.js";
import { discoverProviderModels } from "./discovery.js";

const BALANCE_TIMEOUT_MS = 6000;
const BALANCE_PATHS = ["/credits", "/user/balance", "/balance", "/dashboard/billing/credit_grants"];

/** كود مختصر لنوع المشكلة اللي بيتعرض جنب اسم المزوّد. */
export function failureCode(httpStatus, error = "") {
  const e = String(error || "").toLowerCase();
  if (httpStatus === 401 || httpStatus === 403) return "auth";
  if (httpStatus === 402) return "quota";
  if (httpStatus === 429) return /quota|credit|رصيد|كوتة/.test(e) ? "quota" : "rate";
  if (/quota|insufficient|credit|رصيد|كوتة/.test(e)) return "quota";
  if (httpStatus === 0) return /ماردّش|timeout|مهلة/.test(e) ? "timeout" : "network";
  return `http_${httpStatus}`;
}

/** أول رقم في الرد اسمه بيوحي برصيد أو كريدت. */
function findBalance(data) {
  const seen = new Set();
  const stack = [data];
  while (stack.length && seen.size < 200) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    for (const [k, v] of Object.entries(cur)) {
      if (typeof v === "number" && Number.isFinite(v) && /(credit|balance|remain|available)/i.test(k)) return { field: k, value: v };
      if (typeof v === "string" && v.trim() && !Number.isNaN(Number(v)) && /(credit|balance|remain|available)/i.test(k)) return { field: k, value: Number(v) };
      if (v && typeof v === "object") stack.push(v);
    }
  }
  return null;
}

/** بيجرّب مسارات الرصيد المعروفة بـGET. بيرجع {balance, field, url} أو null. */
async function probeBalance(baseUrl, key) {
  if (!baseUrl || !key) return null;
  const clean = String(baseUrl).replace(/\/+$/, "");
  let origin = "";
  try {
    origin = new URL(clean).origin;
  } catch {
    origin = "";
  }
  const roots = [...new Set([clean, origin].filter(Boolean))];
  const urls = [];
  for (const root of roots) for (const p of BALANCE_PATHS) urls.push(root + p);
  for (const u of urls) {
    let res;
    try {
      res = await fetch(u, {
        method: "GET",
        headers: { authorization: `Bearer ${key}`, accept: "application/json" },
        signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
      });
    } catch {
      continue;
    }
    if (!res.ok) continue;
    const text = await res.text().catch(() => "");
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      continue;
    }
    const hit = findBalance(data);
    if (hit) return { balance: String(hit.value), field: hit.field, url: u };
  }
  return null;
}

/** فحص مزوّد واحد: GET /models بمفتاحه + محاولة قراءة الرصيد، وتسجيل النتيجة. */
export async function checkProviderHealth(env, provider) {
  const started = Date.now();
  const key = await activeProviderKey(env, provider.id);
  const out = await discoverProviderModels(env, provider);
  let balance = "";
  let balanceUrl = "";
  let balanceField = "";
  if (out.ok) {
    const b = await probeBalance(provider.base_url, key);
    if (b) {
      balance = b.balance;
      balanceUrl = b.url;
      balanceField = b.field;
    }
  }
  const code = out.ok ? "ok" : failureCode(out.httpStatus, out.error);
  const rec = {
    id: newId("chk_"),
    provider_id: provider.id,
    ok: out.ok ? 1 : 0,
    http_status: Number(out.httpStatus) || 0,
    code,
    error: String(out.error || "").slice(0, 300),
    models_count: Array.isArray(out.models) ? out.models.length : 0,
    balance,
    balance_url: balanceUrl,
    balance_field: balanceField,
    ms: Date.now() - started,
    checked_at: nowIso(),
  };
  try {
    await run(
      env,
      `INSERT INTO provider_checks (id, provider_id, ok, http_status, code, error, models_count, balance, balance_url, balance_field, ms, checked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [rec.id, rec.provider_id, rec.ok, rec.http_status, rec.code, rec.error, rec.models_count, rec.balance, rec.balance_url, rec.balance_field, rec.ms, rec.checked_at]
    );
  } catch {
    // الجدول لسه ما اتعملش — الفحص نفسه اتنفذ، هنخزنه بعد تحديث قاعدة البيانات.
  }
  return rec;
}

/** فحص كل المزوّدين واحد ورا التاني. */
export async function checkAllProviders(env, providers) {
  const list = Array.isArray(providers) ? providers : (await all(env, "SELECT * FROM providers ORDER BY created_at ASC")) || [];
  const results = [];
  for (const p of list) {
    try {
      results.push(await checkProviderHealth(env, p));
    } catch (err) {
      results.push({ provider_id: p.id, ok: 0, code: "error", error: String((err && err.message) || err).slice(0, 200), models_count: 0, balance: "", checked_at: nowIso(), ms: 0, http_status: 0 });
    }
  }
  return results;
}

/**
 * آخر نتيجة لكل مزوّد + «واقع/شغال من إمتى» (بداية آخر سلسلة بنفس الحالة) + آخر خطأ حصل في طلب حقيقي.
 */
export async function providerHealthMap(env) {
  const out = {};
  let rows = [];
  try {
    rows = await all(env, "SELECT * FROM provider_checks ORDER BY checked_at DESC LIMIT 400");
  } catch {
    rows = [];
  }
  const byProvider = {};
  for (const r of rows) (byProvider[r.provider_id] = byProvider[r.provider_id] || []).push(r);
  for (const [pid, list] of Object.entries(byProvider)) {
    const latest = list[0];
    let since = latest.checked_at;
    for (const r of list) {
      if (Number(r.ok) === Number(latest.ok)) since = r.checked_at;
      else break;
    }
    out[pid] = { latest, since, history: list.slice(0, 6) };
  }
  try {
    const errs = await all(
      env,
      "SELECT provider_id, upstream, last_error, last_error_at FROM model_targets WHERE last_error <> '' ORDER BY last_error_at DESC"
    );
    for (const e of errs) {
      if (!out[e.provider_id]) out[e.provider_id] = { latest: null, since: "", history: [] };
      if (!out[e.provider_id].runtimeError) out[e.provider_id].runtimeError = e;
    }
  } catch {
    // ignore
  }
  return out;
}
