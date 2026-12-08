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

// ---------- سعر البيع لكل نموذج عند المزوّد (target) ----------
// الأدمن بيحدد لكل هدف سعر بيع بالجنيه لكل مليون توكن. الفاتورة بتتحسب بسعر الهدف اللي رد فعلًا،
// ومحدودة بسعر الموديل المنشور (السقف) — يعني العميل مايتحاسبش أكتر من اللي الموديل بيعلن عنه.

function priceNum(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function modelPrice(model, key) {
  const n = Number(model && model[key]);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** أسعار بيع الموديل المنشورة (السقف) — {in, out} أو null لو مش متسعّر. */
export function publishedPrices(model) {
  return { in: modelPrice(model, "price_in_egp"), out: modelPrice(model, "price_out_egp") };
}

/**
 * سعر بيع الهدف الفعلي {in, out} بالجنيه لكل مليون توكن.
 * لو الهدف مالوش سعر مسجّل، بنستخدم سعر الموديل المنشور (يعني الفاتورة زي ما هي لحد ما الأدمن يعدّل).
 * والسقف: سعر الموديل المنشور — مفيش هدف بيتحاسب أغلى من سعر الموديل اللي العميل اختاره.
 */
export function targetSellPrices(model, target) {
  const pub = publishedPrices(model);
  const hasTarget = priceNum(target && target.sell_in_egp) !== null || priceNum(target && target.sell_out_egp) !== null;
  let inP = priceNum(target && target.sell_in_egp);
  let outP = priceNum(target && target.sell_out_egp);
  if (inP === null) inP = pub.in;
  if (outP === null) outP = pub.out;
  let capped = false;
  if (pub.in !== null && inP !== null && inP > pub.in) {
    inP = pub.in;
    capped = true;
  }
  if (pub.out !== null && outP !== null && outP > pub.out) {
    outP = pub.out;
    capped = true;
  }
  return { in: inP, out: outP, seeded: !hasTarget, capped };
}

/** جنيه لكل مليون → ميكرو دولار (الحساب الداخلي) */
function egpPricesToMicros(inPrice, outPrice, promptTokens, completionTokens) {
  const pt = Number(promptTokens) || 0;
  const ct = Number(completionTokens) || 0;
  const egp = (pt / 1e6) * (Number(inPrice) || 0) + (ct / 1e6) * (Number(outPrice) || 0);
  return Math.max(0, Math.round((egp / egpRate()) * 1e6));
}

/**
 * المبلغ اللي بيتخصم من العميل: بسعر الهدف اللي رد فعلًا.
 * لو الهدف مالوش سعر (ولا الموديل)، بنرجع لتكلفة المزوّد زي الأول.
 */
export function chargeForTarget(model, target, costRow, promptTokens, completionTokens) {
  if (isFreeNow(model)) return 0;
  const p = targetSellPrices(model, target);
  if (p.in !== null && p.out !== null) return egpPricesToMicros(p.in, p.out, promptTokens, completionTokens);
  if (isPriced(model)) return costMicros(model, promptTokens, completionTokens) || 0;
  return providerCostMicros(costRow, promptTokens, completionTokens);
}

/**
 * أقصى سعر ممكن يتخصم على أي طلب للموديل ده — بيستخدم في فحص الميزانية قبل ما نكلم المزوّد،
 * عشان الفحص يبقى بنفس سعر الخصم (سقف الموديل) وميتخطاش أبدًا.
 */
export async function modelChargePrices(env, model) {
  const pub = publishedPrices(model);
  let inP = pub.in;
  let outP = pub.out;
  let targets = [];
  try {
    targets = await enabledTargets(env, model.name);
  } catch {
    targets = [];
  }
  for (const t of targets) {
    const p = targetSellPrices(model, t);
    if (p.in !== null && (inP === null || p.in > inP)) inP = p.in;
    if (p.out !== null && (outP === null || p.out > outP)) outP = p.out;
  }
  return { in: inP, out: outP };
}

/**
 * هامش الربح لكل هدف: (سعر البيع − تكلفة المزوّد) ÷ سعر البيع.
 * free = تكلفة المزوّد صفر (النموذج مجاني عنده) — ربح صافي.
 */
export function targetMargin(model, target, costRow) {
  const sell = targetSellPrices(model, target);
  const cost = costEgpPerMillion(costRow);
  const cIn = cost ? Number(cost.in) || 0 : 0;
  const cOut = cost ? Number(cost.out) || 0 : 0;
  const pct = (s, c) => (Number.isFinite(s) && s > 0 ? ((s - c) / s) * 100 : null);
  return { in: pct(sell.in, cIn), out: pct(sell.out, cOut), free: !costRow || (cIn === 0 && cOut === 0) };
}

/** الهدف أغلى من سعر بيعه؟ (مقارنة لكل مليون توكن) — علامة خطر خسارة. */
export function targetAboveSalePrice(model, costRow, target = null) {
  const c = costEgpPerMillion(costRow);
  if (!c) return false;
  const sell = targetSellPrices(model, target);
  if (sell.in === null || sell.out === null) return false;
  return c.in > sell.in + 1e-9 || c.out > sell.out + 1e-9;
}

/** القديمة: بتحسب بسعر الموديل من غير ما تعرف الهدف. سايبينها للتوافق. */
export function chargeMicros(model, costRow, promptTokens, completionTokens) {
  if (isFreeNow(model)) return 0;
  if (isPriced(model)) return costMicros(model, promptTokens, completionTokens) || 0;
  return providerCostMicros(costRow, promptTokens, completionTokens);
}

/** حفظ سعر بيع هدف واحد. فاضي = يشيل السعر المسجّل ويرجع لسعر الموديل. */
export async function saveTargetPrices(env, modelName, targetId, { inPrice, outPrice }) {
  const row = await one(env, "SELECT id FROM model_targets WHERE id = ? AND model_name = ?", [targetId, modelName]);
  if (!row) return { ok: false, error: "النموذج مش موجود على الموديل ده." };
  const parse = (v) => {
    const raw = String(v ?? "").replace(/,/g, "").trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };
  const pin = parse(inPrice);
  const pout = parse(outPrice);
  if (Number.isNaN(pin) || Number.isNaN(pout)) return { ok: false, error: "السعر لازم يكون رقم صفر أو أكتر، أو يتساب فاضي." };
  try {
    await run(env, "UPDATE model_targets SET sell_in_egp = ?, sell_out_egp = ? WHERE id = ?", [pin, pout, targetId]);
  } catch (err) {
    return { ok: false, error: "مقدرناش نحفظ السعر: " + (err && err.message ? err.message : "خطأ") };
  }
  return { ok: true, cleared: pin === null && pout === null };
}

/**
 * بذر أسعار البيع للأهداف اللي لسه من غير سعر: سعر الموديل المنشور اللي الهدف بيخدمه.
 * الهدف: مفيش أي تغيير في فواتير المستخدمين لحد ما الأدمن يعدّل بنفسه.
 */
export async function seedTargetPrices(env) {
  try {
    await run(
      env,
      `UPDATE model_targets SET
         sell_in_egp = COALESCE(sell_in_egp, (SELECT m.price_in_egp FROM models m WHERE m.name = model_targets.model_name)),
         sell_out_egp = COALESCE(sell_out_egp, (SELECT m.price_out_egp FROM models m WHERE m.name = model_targets.model_name))
       WHERE sell_in_egp IS NULL OR sell_out_egp IS NULL`
    );
    return true;
  } catch {
    return false;
  }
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
    const targetId = newId("tgt_");
    await run(
      env,
      "INSERT INTO model_targets (id, model_name, provider_id, key_id, upstream, enabled, sort_order, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
      [targetId, modelName, key.provider_id, keyId, up, max, nowIso()]
    );
    // بذر سعر البيع من سعر الموديل المنشور: الهدف الجديد بيدخل بنفس سعر الموديل لحد ما الأدمن يظبطه.
    try {
      const mdl = await getModel(env, modelName);
      const pub = publishedPrices(mdl);
      if (pub.in !== null && pub.out !== null) {
        await run(env, "UPDATE model_targets SET sell_in_egp = ?, sell_out_egp = ? WHERE id = ?", [pub.in, pub.out, targetId]);
      }
    } catch {
      // الأعمدة لسه ما اتعملتش — البذر هيتعمل مع تحديث الهيكل
    }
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

/**
 * تحديث هيكل التسعير من داخل الـ Worker نفسه — مرة واحدة لكل نسخة، من غير أي صلاحيات
 * D1 من برّه. لو الأعمدة موجودة أصلاً، مفيش أي شغل بيتعمل.
 */
let PRICING_READY = false;
export async function ensureTargetPricing(env) {
  if (PRICING_READY) return true;
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'target_pricing_v1'");
    if (row) {
      PRICING_READY = true;
      return true;
    }
  } catch {
    // جدول الإعدادات لسه ما اتعملش
  }
  for (const sql of [
    "ALTER TABLE model_targets ADD COLUMN sell_in_egp REAL",
    "ALTER TABLE model_targets ADD COLUMN sell_out_egp REAL",
    "ALTER TABLE requests ADD COLUMN target_id TEXT",
    "ALTER TABLE pending_charges ADD COLUMN target_id TEXT",
  ]) {
    try {
      await run(env, sql);
    } catch {
      // العمود موجود بالفعل
    }
  }
  await seedTargetPrices(env);
  try {
    await run(env, "INSERT INTO settings (key, value) VALUES ('target_pricing_v1', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [nowIso()]);
  } catch {
    // لو الإعدادات مش متاحة، بنجرّب تاني في الطلب اللي بعده
  }
  PRICING_READY = true;
  return true;
}
