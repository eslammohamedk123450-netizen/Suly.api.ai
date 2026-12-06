// الموديلات وعائلاتها وأسعارها بالجنيه المصري — كلها بتتدار من لوحة التحكم وبتتخزن في D1.
import { all, one, run, newId, nowIso } from "./db.js";
import { DEFAULT_MODELS, EGP_PER_USD } from "../config.js";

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

export function isRouted(model) {
  return Boolean(model) && (Boolean(model.upstream) || Boolean(model.provider_id));
}

/** تكلفة الطلب: من سعر الجنيه لكل مليون توكن، بترجع بالميكرو دولار (الحساب الداخلي). */
export function costMicros(model, promptTokens, completionTokens) {
  if (!isPriced(model)) return null;
  const egp = ((Number(promptTokens) || 0) / 1e6) * model.price_in_egp + ((Number(completionTokens) || 0) / 1e6) * model.price_out_egp;
  return Math.max(0, Math.round((egp / EGP_PER_USD) * 1e6));
}
