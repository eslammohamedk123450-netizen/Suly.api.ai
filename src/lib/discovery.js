// جلب قائمة الموديلات المتاحة من المزوّد نفسه بمفتاحه، وتخزينها عشان ما تتجابش كل مرة.
import { one, run, nowIso } from "./db.js";
import { activeProviderKey } from "./routing.js";

const TIMEOUT_MS = 15000;

async function allRows(env) {
  const res = await env.DB.prepare("SELECT * FROM provider_models").all();
  return res.results || [];
}

export async function getProviderModelLists(env) {
  try {
    const rows = await allRows(env);
    const out = {};
    for (const r of rows) {
      let models = [];
      try {
        models = JSON.parse(r.models || "[]");
      } catch {
        models = [];
      }
      out[r.provider_id] = { ...r, models };
    }
    return out;
  } catch {
    return {};
  }
}

export async function getProviderModelList(env, providerId) {
  const row = await one(env, "SELECT * FROM provider_models WHERE provider_id = ?", [providerId]);
  if (!row) return null;
  let models = [];
  try {
    models = JSON.parse(row.models || "[]");
  } catch {
    models = [];
  }
  return { ...row, models };
}

async function save(env, providerId, { status, models = [], error = "", httpStatus = 0, url = "" }) {
  const fetchedAt = nowIso();
  await run(
    env,
    `INSERT INTO provider_models (provider_id, fetched_at, status, error, http_status, url, models, count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(provider_id) DO UPDATE SET fetched_at = excluded.fetched_at, status = excluded.status,
       error = excluded.error, http_status = excluded.http_status, url = excluded.url,
       models = excluded.models, count = excluded.count`,
    [providerId, fetchedAt, status, String(error || "").slice(0, 300), httpStatus, url, JSON.stringify(models), models.length]
  );
  return { ok: status === "ok", status, models, error, httpStatus, fetchedAt, url };
}

function idsFrom(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data.map((m) => (typeof m === "string" ? m : m && (m.id || m.name))).filter(Boolean);
  if (Array.isArray(data.data)) return data.data.map((m) => m && (m.id || m.name)).filter(Boolean);
  if (Array.isArray(data.models)) return data.models.map((m) => (typeof m === "string" ? m : m && (m.name || m.id))).filter(Boolean);
  return [];
}

async function tryFetch(url, headers) {
  const started = Date.now();
  let res;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const timedOut = String(err && err.name) === "TimeoutError" || String(err && err.name) === "AbortError";
    return { ok: false, error: timedOut ? `المزوّد ماردّش في ${Math.round(TIMEOUT_MS / 1000)} ثانية.` : "مش قادر أوصل للمزوّد.", httpStatus: 0, url, ms: Date.now() - started };
  }
  const text = await res.text().catch(() => "");
  let data = null;
  let parseError = false;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    parseError = true;
  }
  if (!res.ok) {
    const apiMsg = data && (data.error?.message || data.error || data.message || data.detail);
    const msg = typeof apiMsg === "string" ? apiMsg : text.slice(0, 200);
    return {
      ok: false,
      httpStatus: res.status,
      url,
      ms: Date.now() - started,
      error:
        res.status === 401 || res.status === 403
          ? `المزوّد رفض المفتاح (${res.status}). راجع المفتاح أو صلاحياته.`
          : `المزوّد رجّع ${res.status}${msg ? ": " + msg : ""}`,
    };
  }
  if (parseError) return { ok: false, httpStatus: res.status, url, ms: Date.now() - started, error: "رد المزوّد مش JSON صالح، فمش قادرين نقرا قائمة النماذج." };
  const ids = [...new Set(idsFrom(data).map((s) => String(s).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (!ids.length) return { ok: false, httpStatus: res.status, url, ms: Date.now() - started, error: "المزوّد رد بنجاح بس من غير أي موديلات في الرد." };
  return { ok: true, httpStatus: res.status, url, ms: Date.now() - started, models: ids };
}

/** بيجيب النماذج من المزوّد ويخزنها. بيرجع النتيجة اللي اتخزنت. */
export async function discoverProviderModels(env, provider) {
  const key = await activeProviderKey(env, provider.id);
  if (!key) return await save(env, provider.id, { status: "error", error: "مفيش مفتاح فعّال للمزوّد. ضيف مفتاح الأول." });

  const base = String(provider.base_url || "").replace(/\/+$/, "");
  const attempts = [{ url: `${base}/models`, headers: { authorization: `Bearer ${key}`, accept: "application/json" } }];
  // Google وبيئاته بتحب المفتاح في الكويري بدل الهيدر.
  if (/googleapis\.com|generativelanguage|makersuite/.test(base)) {
    attempts.push({ url: `${base}/models?key=${encodeURIComponent(key)}`, headers: { accept: "application/json" } });
  }

  let last = null;
  for (const a of attempts) {
    const out = await tryFetch(a.url, a.headers);
    if (out.ok) return await save(env, provider.id, { status: "ok", models: out.models, httpStatus: out.httpStatus, url: out.url });
    last = out;
    if (!(out.httpStatus === 401 || out.httpStatus === 403)) break;
  }
  return await save(env, provider.id, { status: "error", error: last?.error || "فشل جلب القائمة.", httpStatus: last?.httpStatus || 0, url: last?.url || "" });
}
