// الموديلات وعائلاتها وأسعارها بالجنيه المصري — كلها بتتدار من لوحة التحكم وبتتخزن في D1.
import { all, one, run, newId, nowIso } from "./db.js";
import { DEFAULT_MODELS, EGP_PER_USD } from "../config.js";
import { egpRate } from "./money.js";

// الأسماء القديمة من غير رقم بتفضل شغالة كـ alias على الاسم المرقّم.
export const MODEL_ALIASES = {
  "suly-onyx": "suly-onyx-3.0",
  "suly-apex": "suly-apex-3.0",
};

export const CAPABILITIES = [
  { key: "speed", label: "سرعة" },
  { key: "long_context", label: "سياق طويل" },
  { key: "reasoning", label: "استدلال" },
  { key: "coding", label: "كود" },
  { key: "arabic", label: "عربي" },
  { key: "vision", label: "صور" },
];

function num(v) {
  return v === null || v === undefined || v === "" ? null : Number(v);
}

function normalize(m, i) {
  let caps = [];
  try {
    caps = m.capabilities ? JSON.parse(m.capabilities) : [];
  } catch {
    caps = [];
  }
  return {
    name: m.name,
    family: m.family || null,
    level: m.level || "",
    label: m.label || m.name,
    provider: m.provider || "gemini",
    provider_id: m.provider_id || null,
    upstream: m.upstream || null,
    description: m.description || "",
    capabilities: Array.isArray(caps) ? caps : [],
    enabled: m.enabled === undefined ? true : Boolean(Number(m.enabled)),
    price_in_egp: num(m.price_in_egp),
    price_out_egp: num(m.price_out_egp),
    free_until: m.free_until || null,
    sort_order: m.sort_order || i,
  };
}

export async function listFamilies(env) {
  let rows = [];
  try {
    rows = await all(env, "SELECT * FROM families ORDER BY sort_order ASC, name ASC");
  } catch {
    rows = [];
  }
  if (!rows.length) {
    rows = [
      { name: "onyx", label: "Suly Onyx", description: "العائلة السريعة الاقتصادية.", sort_order: 1 },
      { name: "apex", label: "Suly Apex", description: "العائلة الأقوى للتحليل والكتابة الطويلة.", sort_order: 2 },
    ];
  }
  return rows;
}

/** كل الموديلات. includeDisabled=true بترجّع الموقوفة كمان (للوحة التحكم). */
export async function listModels(env, { includeDisabled = false } = {}) {
  let rows = [];
  try {
    rows = await all(env, "SELECT * FROM models ORDER BY sort_order ASC, name ASC");
  } catch {
    rows = [];
  }
  if (!rows.length) rows = DEFAULT_MODELS.map((m, i) => ({ ...m, enabled: 1, sort_order: i }));
  const byName = new Map();
  for (const row of rows) {
    const m = normalize(row);
    const wasAlias = Boolean(MODEL_ALIASES[m.name]);
    m.alias = wasAlias ? m.name : null;
    if (wasAlias) m.name = MODEL_ALIASES[m.name];
    const prev = byName.get(m.name);
    // الصف بالاسم المرقّم بيكسب دايمًا على صف الـ alias القديم
    if (!prev || (prev.alias && !wasAlias)) byName.set(m.name, m);
  }
  const list = Array.from(byName.values());
  return includeDisabled ? list : list.filter((m) => m.enabled);
}

export async function getModel(env, name) {
  const wanted = MODEL_ALIASES[name] || name;
  const list = await listModels(env, { includeDisabled: true });
  return list.find((m) => m.name === wanted) || null;
}

export async function createModel(env, { family, level, label, description, capabilities = [] }) {
  const cleanLevel = String(level || "").trim().replace(/\s+/g, "");
  if (!family || !cleanLevel) return { ok: false, error: "لازم العائلة والمستوى." };
  const base = `suly-${family}-${cleanLevel}`;
  const name = base.toLowerCase().replace(/[^a-z0-9.\-]/g, "");
  const exists = await getModel(env, name);
  if (exists) return { ok: false, error: `الموديل ${name} موجود بالفعل.` };
  const max = await one(env, "SELECT COALESCE(MAX(sort_order),0) AS m FROM models");
  await run(
    env,
    `INSERT INTO models (name, family, level, label, provider, description, capabilities, enabled, sort_order, updated_at)
     VALUES (?, ?, ?, ?, 'gemini', ?, ?, 1, ?, ?)`,
    [name, family, cleanLevel, label || `Suly ${family} ${cleanLevel}`, description || "", JSON.stringify(capabilities), (max?.m || 0) + 1, nowIso()]
  );
  return { ok: true, name };
}

export async function createFamily(env, { name, label, description }) {
  const clean = String(name || "").trim().toLowerCase().replace(/[^a-z0-9\-]/g, "");
  if (!clean) return { ok: false, error: "اسم العائلة لازم يكون حروف إنجليزي وأرقام." };
  const existing = await one(env, "SELECT name FROM families WHERE name = ?", [clean]);
  if (existing) return { ok: false, error: "العائلة موجودة بالفعل." };
  const max = await one(env, "SELECT COALESCE(MAX(sort_order),0) AS m FROM families");
  await run(env, "INSERT INTO families (name, label, description, sort_order, created_at) VALUES (?, ?, ?, ?, ?)", [
    clean, label || clean, description || "", (max?.m || 0) + 1, nowIso(),
  ]);
  return { ok: true, name: clean };
}

/** الموديل جاهز للاستخدام لو مفعّل ومربوط بمزوّد وسعره متحدد. */
export function isPriced(model) {
  return Boolean(model) && Number.isFinite(model.price_in_egp) && Number.isFinite(model.price_out_egp);
}

// ---------- مجاني لحد تاريخ: قبل التاريخ السعر الفعلي صفر، وبعده بيرجع لسعر البيع المسجل ----------
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** الموديل مجاني دلوقتي لو فيه free_until لسه ما عدّاش. */
export function isFreeNow(model) {
  if (!model || !model.free_until) return false;
  const t = Date.parse(String(model.free_until));
  return Number.isFinite(t) && Date.now() < t;
}

/** «16 ديسمبر» بتوقيت القاهرة، للعرض في الواجهة. */
export function freeUntilLabel(model) {
  if (!model || !model.free_until) return "";
  const d = new Date(String(model.free_until));
  if (!Number.isFinite(d.getTime())) return "";
  let day = 0, month = 0;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
    const val = (t) => (parts.find((x) => x.type === t) || {}).value || "";
    day = Number(val("day"));
    month = Number(val("month"));
  } catch (e) {
    day = d.getUTCDate();
    month = d.getUTCMonth() + 1;
  }
  if (!day || !month) return "";
  return `${day} ${AR_MONTHS[month - 1] || ""}`.trim();
}

export function isRouted(model) {
  return Boolean(model) && (Boolean(model.upstream) || Boolean(model.provider_id));
}

/** تكلفة الطلب: من سعر الجنيه لكل مليون توكن، بترجع بالميكرو دولار (الحساب الداخلي). */
export function costMicros(model, promptTokens, completionTokens) {
  if (!isPriced(model)) return null;
  if (isFreeNow(model)) return 0;
  const egp = ((Number(promptTokens) || 0) / 1e6) * model.price_in_egp + ((Number(completionTokens) || 0) / 1e6) * model.price_out_egp;
  return Math.max(0, Math.round((egp / egpRate()) * 1e6));
}

// ---------- نماذج الموديل (targets): مفتاح مزوّد + موديل عنده، بترتيب أولوية ----------

const TARGET_SELECT = `SELECT t.*, p.name AS provider_name, p.base_url AS provider_base,
                              k.label AS key_label, k.key_hint AS key_hint, k.status AS key_status
                         FROM model_targets t
                         LEFT JOIN providers p ON p.id = t.provider_id
                         LEFT JOIN provider_keys k ON k.id = t.key_id`;

export async function listTargets(env, modelName) {
  try {
    return await all(env, `${TARGET_SELECT} WHERE t.model_name = ? ORDER BY t.sort_order ASC, t.created_at ASC`, [modelName]);
  } catch {
    return [];
  }
}

export async function listCosts(env) {
  try {
    return await all(env, "SELECT * FROM model_costs");
  } catch {
    return [];
  }
}

/** مفتاح الخريطة: provider_id|upstream */
export async function costMap(env) {
  const out = {};
  for (const r of await listCosts(env)) out[`${r.provider_id}|${r.upstream}`] = r;
  return out;
}

export async function getCost(env, providerId, upstream) {
  if (!providerId || !upstream) return null;
  try {
    return await one(env, "SELECT * FROM model_costs WHERE provider_id = ? AND upstream = ?", [providerId, upstream]);
  } catch {
    return null;
  }
}

export async function saveCost(env, { providerId, upstream, inPrice, outPrice, currency }) {
  if (!providerId || !upstream) return { ok: false, error: "ناقص مزوّد أو موديل." };
  const num = (v) => {
    const n = Number(String(v ?? "").replace(/,/g, ""));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const cur = String(currency || "EGP").toUpperCase() === "USD" ? "USD" : "EGP";
  const existing = await getCost(env, providerId, upstream);
  try {
    if (existing) {
      await run(env, "UPDATE model_costs SET in_price = ?, out_price = ?, currency = ?, updated_at = ? WHERE id = ?", [num(inPrice), num(outPrice), cur, nowIso(), existing.id]);
    } else {
      await run(env, "INSERT INTO model_costs (id, provider_id, upstream, in_price, out_price, currency, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [newId("cost_"), providerId, upstream, num(inPrice), num(outPrice), cur, nowIso()]);
    }
  } catch (err) {
    return { ok: false, error: "مقدرناش نحفظ التكلفة: " + (err && err.message ? err.message : "خطأ") };
  }
  return { ok: true };
}

/**
 * المبلغ اللي بيتخصم من رصيد المستخدم بالميكرو-دولار.
 * لو الأدمن حط سعر بيع للموديل، بنستخدمه. لو لأ، بنستخدم تكلفة المزوّد المسجّلة.
 * ولو مفيش تكلفة مسجّلة خالص، التكلفة صفر (والأدمن بيشوف تنبيه في صفحة الموديل).
 */
/** تكلفة المزوّد الفعلية للطلب (بالميكرو-دولار) — داخلية، مش اللي بيتخصم من العميل. */
export function providerCostMicros(costRow, promptTokens, completionTokens) {
  if (!costRow) return 0;
  const pt = Number(promptTokens) || 0;
  const ct = Number(completionTokens) || 0;
  const amount = (pt * Number(costRow.in_price || 0) + ct * Number(costRow.out_price || 0)) / 1e6;
  const usd = String(costRow.currency || "EGP").toUpperCase() === "USD" ? amount : amount / egpRate();
  return Math.max(0, Math.round(usd * 1e6));
}

/** تكلفة المزوّد بالجنيه لكل مليون توكن (الدولار بيتحوّل بسعر الصرف الداخلي). */
export function costEgpPerMillion(costRow) {
  if (!costRow) return null;
  const k = String(costRow.currency || "EGP").toUpperCase() === "USD" ? egpRate() : 1;
  return { in: Number(costRow.in_price || 0) * k, out: Number(costRow.out_price || 0) * k };
}

/** الهدف أغلى من سعر بيع الموديل؟ (مقارنة لكل مليون توكن) — علامة خطر خسارة. */
export function targetAboveSalePrice(model, costRow) {
  const c = costEgpPerMillion(costRow);
  if (!c || !isPriced(model)) return false;
  return c.in > Number(model.price_in_egp) + 1e-9 || c.out > Number(model.price_out_egp) + 1e-9;
}

export function chargeMicros(model, costRow, promptTokens, completionTokens) {
  if (isFreeNow(model)) return 0;
  if (isPriced(model)) return costMicros(model, promptTokens, completionTokens) || 0;
  return providerCostMicros(costRow, promptTokens, completionTokens);
}

export async function targetsByModel(env) {
  try {
    const rows = await all(env, `${TARGET_SELECT} ORDER BY t.model_name ASC, t.sort_order ASC`);
    const out = {};
    for (const r of rows) (out[r.model_name] = out[r.model_name] || []).push(r);
    return out;
  } catch {
    return {};
  }
}

export async function enabledTargets(env, modelName) {
  return (await listTargets(env, modelName)).filter((t) => Number(t.enabled) === 1);
}

export async function addTargets(env, modelName, keyId, upstreams) {
  const key = await one(env, "SELECT id, provider_id, status FROM provider_keys WHERE id = ?", [keyId]);
  if (!key) return { ok: false, error: "المفتاح مش موجود." };
  const list = (Array.isArray(upstreams) ? upstreams : [upstreams]).map((x) => String(x || "").trim()).filter(Boolean);
  if (!list.length) return { ok: false, error: "اختار نموذج واحد على الأقل." };
  let max = (await one(env, "SELECT COALESCE(MAX(sort_order),0) AS m FROM model_targets WHERE model_name = ?", [modelName]))?.m || 0;
  let added = 0;
  let skipped = 0;
  for (const up of list) {
    const dup = await one(env, "SELECT id FROM model_targets WHERE model_name = ? AND key_id = ? AND upstream = ?", [modelName, keyId, up]);
    if (dup) { skipped += 1; continue; }
    max += 1;
    await run(
      env,
      "INSERT INTO model_targets (id, model_name, provider_id, key_id, upstream, enabled, sort_order, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
      [newId("tgt_"), modelName, key.provider_id, keyId, up, max, nowIso()]
    );
    added += 1;
  }
  return { ok: true, added, skipped };
}

export async function moveTarget(env, modelName, id, dir) {
  const rows = await all(env, "SELECT id FROM model_targets WHERE model_name = ? ORDER BY sort_order ASC, created_at ASC", [modelName]);
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return { ok: false };
  const j = dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= rows.length) return { ok: true };
  const ids = rows.map((r) => r.id);
  const moved = ids.splice(i, 1)[0];
  ids.splice(j, 0, moved);
  for (let k = 0; k < ids.length; k++) await run(env, "UPDATE model_targets SET sort_order = ? WHERE id = ?", [k, ids[k]]);
  return { ok: true };
}

export async function toggleTarget(env, modelName, id) {
  const row = await one(env, "SELECT id, enabled FROM model_targets WHERE id = ? AND model_name = ?", [id, modelName]);
  if (!row) return { ok: false };
  await run(env, "UPDATE model_targets SET enabled = ? WHERE id = ?", [Number(row.enabled) === 1 ? 0 : 1, id]);
  return { ok: true };
}

export async function deleteTarget(env, modelName, id) {
  await run(env, "DELETE FROM model_targets WHERE id = ? AND model_name = ?", [id, modelName]);
  return { ok: true };
}

/** تسجيل نتيجة آخر استخدام للنموذج (نجاح أو خطأ) عشان تبان في الشاشة. */
export async function markTarget(env, id, { ok, error = "" }) {
  try {
    if (ok) await run(env, "UPDATE model_targets SET last_ok_at = ?, last_error = '', last_error_at = NULL WHERE id = ?", [nowIso(), id]);
    else await run(env, "UPDATE model_targets SET last_error = ?, last_error_at = ? WHERE id = ?", [String(error).slice(0, 200), nowIso(), id]);
  } catch {
    // الجدول لسه ما اتعملش
  }
}
