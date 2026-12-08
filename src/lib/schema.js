// تحديث هيكل قاعدة البيانات من داخل الـ Worker نفسه (idempotent).
// بيتنفذ من زرار في لوحة التحكم، عشان مانحتاجش صلاحيات D1 من برّه.
import { all, one, run } from "./db.js";
import { nowIso } from "./db.js";
import { seedTargetPrices } from "./models.js";

const DDL = [
  `CREATE TABLE IF NOT EXISTS families (
     name TEXT PRIMARY KEY, label TEXT, description TEXT, sort_order INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS models (
     name TEXT PRIMARY KEY, family TEXT, level TEXT, label TEXT, provider TEXT DEFAULT '',
     provider_id TEXT, upstream TEXT, description TEXT, capabilities TEXT,
     enabled INTEGER DEFAULT 1, price_in_egp REAL, price_out_egp REAL, sort_order INTEGER DEFAULT 0, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS providers (
     id TEXT PRIMARY KEY, name TEXT, base_url TEXT, kind TEXT DEFAULT 'openai', created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS provider_keys (
     id TEXT PRIMARY KEY, provider_id TEXT, label TEXT, key_enc TEXT, key_hint TEXT,
     status TEXT DEFAULT 'active', created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS topups (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount_egp REAL NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
     note TEXT, created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT)`,
  `CREATE INDEX IF NOT EXISTS idx_topups_status ON topups(status, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_provider_keys_provider ON provider_keys(provider_id, status)`,
];

const SEED_FAMILIES = [
  ["onyx", "Suly Onyx", "العائلة السريعة الاقتصادية: للشات والمهام اليومية والتلخيص.", 1],
  ["apex", "Suly Apex", "العائلة الأقوى: للتحليل والكتابة الطويلة والكود المعقّد.", 2],
];

// capability keys: speed, long_context, reasoning, coding, arabic, vision
const SEED_MODELS = [
  ["suly-onyx-3.0", "onyx", "3.0", "Suly Onyx 3.0", "", null,
    "أرخص وأسرع مستوى: مناسب للشات اليومي والردود القصيرة والتلخيص السريع.",
    ["speed", "arabic"], 1, 1],
  ["suly-onyx-4", "onyx", "4", "Suly Onyx 4", "", null,
    "خطوة أعلى في الفهم والتلخيص، وبيستحمل نص أطول من 3.0.",
    ["speed", "long_context", "arabic"], 1, 2],
  ["suly-onyx-4.5", "onyx", "4.5", "Suly Onyx 4.5", "", null,
    "أدق في الاستدلال والكتابة، ومناسب للمهام اللي فيها خطوات متتابعة.",
    ["speed", "reasoning", "coding", "arabic"], 1, 3],
  ["suly-onyx-5", "onyx", "5", "Suly Onyx 5", "", null,
    "أعلى مستوى في أونيكس: أفضل جودة تحليل وكود مع سرعة مقبولة.",
    ["reasoning", "coding", "long_context", "arabic"], 1, 4],
  ["suly-apex-3.0", "apex", "3.0", "Suly Apex 3.0", "", null,
    "بداية عائلة أبكس: كتابة أطول وأدق من أرخص مستوى في أونيكس.",
    ["speed", "long_context", "arabic"], 1, 5],
  ["suly-apex-4", "apex", "4", "Suly Apex 4", "", null,
    "تحليل أعمق وكتابة أطول نفس، مناسب للتقارير والمحتوى.",
    ["reasoning", "long_context", "arabic"], 1, 6],
  ["suly-apex-4.5", "apex", "4.5", "Suly Apex 4.5", "", null,
    "استدلال أقوى وكود أنضف، وبيقرا سياق أطول في المرة الواحدة.",
    ["reasoning", "coding", "long_context", "arabic"], 1, 7],
  ["suly-apex-5", "apex", "5", "Suly Apex 5", "", null,
    "أقوى مستوى عندنا: أعلى جودة في التحليل المعقّد والكود والكتابة الطويلة.",
    ["reasoning", "coding", "long_context", "arabic", "vision"], 1, 8],
];

const BILLING_DDL = [
  `CREATE TABLE IF NOT EXISTS topup_requests (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL,
    package_id    TEXT NOT NULL DEFAULT '',
    amount_egp    INTEGER NOT NULL,
    credit_micros INTEGER NOT NULL DEFAULT 0,
    status        TEXT NOT NULL DEFAULT 'pending',
    decided_by    TEXT,
    decided_at    TEXT,
    created_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS topup_proofs (
    topup_id   TEXT PRIMARY KEY,
    mime       TEXT NOT NULL DEFAULT 'image/jpeg',
    bytes      INTEGER NOT NULL DEFAULT 0,
    data       TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_topup_user ON topup_requests(user_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_topup_status ON topup_requests(status, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code)",
];

// التحقق من البريد وأكواد الاستعادة + النسخ الاحتياطية.
const EMAIL_DDL = [
  `CREATE TABLE IF NOT EXISTS email_codes (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, purpose TEXT NOT NULL,
     code_hash TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, ip TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, reason TEXT)`,
  "CREATE INDEX IF NOT EXISTS idx_email_codes_user ON email_codes(user_id, purpose, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_email_codes_ip ON email_codes(ip, created_at DESC)",
  `CREATE TABLE IF NOT EXISTS backups (
     id TEXT PRIMARY KEY, created_at TEXT NOT NULL, tables TEXT NOT NULL DEFAULT '[]',
     bytes INTEGER NOT NULL DEFAULT 0, parts INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT 'cron')`,
  `CREATE TABLE IF NOT EXISTS backup_chunks (
     backup_id TEXT NOT NULL, seq INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (backup_id, seq))`,
];

// قائمة الموديلات اللي بنجيبها من كل مزوّد.
const DISCOVERY_DDL = [
  `CREATE TABLE IF NOT EXISTS provider_models (
     provider_id TEXT PRIMARY KEY, fetched_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok',
     error TEXT NOT NULL DEFAULT '', http_status INTEGER NOT NULL DEFAULT 0, url TEXT NOT NULL DEFAULT '',
     models TEXT NOT NULL DEFAULT '[]', count INTEGER NOT NULL DEFAULT 0)`,
];

// نماذج الموديل: كل موديل بيتربط بأكتر من (مفتاح مزوّد + موديل عند المزوّد) بترتيب أولوية.
const TARGETS_DDL = [
  `CREATE TABLE IF NOT EXISTS model_targets (
     id TEXT PRIMARY KEY, model_name TEXT NOT NULL, provider_id TEXT NOT NULL, key_id TEXT NOT NULL,
     upstream TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0,
     sell_in_egp REAL, sell_out_egp REAL,
     last_ok_at TEXT, last_error TEXT, last_error_at TEXT, created_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS idx_model_targets ON model_targets(model_name, sort_order)",
];

// سعر بيع كل نموذج عند المزوّد (target) + تسجيل الهدف اللي رد فعلًا في كل طلب.
const TARGET_PRICE_ALTERS = [
  "ALTER TABLE model_targets ADD COLUMN sell_in_egp REAL",
  "ALTER TABLE model_targets ADD COLUMN sell_out_egp REAL",
  "ALTER TABLE requests ADD COLUMN target_id TEXT",
  "ALTER TABLE pending_charges ADD COLUMN target_id TEXT",
  "CREATE INDEX IF NOT EXISTS idx_requests_target ON requests(target_id)",
];

// تكلفة المزوّد لكل نموذج مربوط — داخلية للأدمن بس، مش سعر بيع ومش بتظهر للمستخدم.
const COSTS_DDL = [
  `CREATE TABLE IF NOT EXISTS model_costs (
     id TEXT PRIMARY KEY, provider_id TEXT NOT NULL, upstream TEXT NOT NULL,
     in_price REAL NOT NULL DEFAULT 0, out_price REAL NOT NULL DEFAULT 0,
     currency TEXT NOT NULL DEFAULT 'EGP', note TEXT, updated_at TEXT NOT NULL)`,
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_model_costs ON model_costs(provider_id, upstream)",
];

// فحص صحة المزوّدين: كل فحص بيتسجل عشان نعرف المزوّد وقع إمتى (GET بس، من غير أي توكنز).
const HEALTH_DDL = [
  `CREATE TABLE IF NOT EXISTS provider_checks (
     id TEXT PRIMARY KEY, provider_id TEXT NOT NULL, ok INTEGER NOT NULL DEFAULT 0,
     http_status INTEGER NOT NULL DEFAULT 0, code TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
     models_count INTEGER NOT NULL DEFAULT 0, balance TEXT NOT NULL DEFAULT '',
     balance_url TEXT NOT NULL DEFAULT '', balance_field TEXT NOT NULL DEFAULT '',
     ms INTEGER NOT NULL DEFAULT 0, checked_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS idx_provider_checks ON provider_checks(provider_id, checked_at DESC)",
];

// إشعارات المستخدمين (الجرس في «لوحتي»).
const NOTIF_DDL = [
  `CREATE TABLE IF NOT EXISTS notifications (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'free',
     title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL, read_at TEXT, created_by TEXT)`,
  "CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_notif_unread ON notifications(user_id, read_at)",
  `CREATE TABLE IF NOT EXISTS identity_blocks (
     id TEXT PRIMARY KEY, user_id TEXT, key_id TEXT, model TEXT, surface TEXT,
     question TEXT, snippet TEXT, action TEXT, created_at TEXT)`,
  "CREATE INDEX IF NOT EXISTS idx_identity_blocks ON identity_blocks(created_at DESC)",
];

// أعمدة اتضافت بعد أول نسخة — ALTER بيرمي لو العمود موجود، فبنعديه.
const ALTERS = [
  "ALTER TABLE users ADD COLUMN email_verified_at TEXT",
  "ALTER TABLE users ADD COLUMN deleted_at TEXT",
  "ALTER TABLE users ADD COLUMN purge_after TEXT",
  "ALTER TABLE users ADD COLUMN restricted_at TEXT",
  "ALTER TABLE users ADD COLUMN restrict_reason TEXT",
  "ALTER TABLE models ADD COLUMN free_until TEXT",
  "ALTER TABLE requests ADD COLUMN target_label TEXT",
  "ALTER TABLE requests ADD COLUMN attempts TEXT",
  "ALTER TABLE requests ADD COLUMN target_cost_micros INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE pending_charges ADD COLUMN target_cost_micros INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE topup_requests ADD COLUMN method TEXT",
  "ALTER TABLE topup_requests ADD COLUMN sender TEXT",
  "ALTER TABLE topup_requests ADD COLUMN code TEXT",
  "ALTER TABLE topup_requests ADD COLUMN proof_at TEXT",
  "ALTER TABLE topup_requests ADD COLUMN proof_mime TEXT",
  "ALTER TABLE topup_requests ADD COLUMN proof_bytes INTEGER",
  "ALTER TABLE topup_requests ADD COLUMN reject_reason TEXT",
  "ALTER TABLE topup_requests ADD COLUMN note TEXT",
  "ALTER TABLE api_keys ADD COLUMN cap_micros INTEGER",
  "ALTER TABLE api_keys ADD COLUMN expires_at TEXT",
  "ALTER TABLE api_keys ADD COLUMN key_last4 TEXT",
  "ALTER TABLE users ADD COLUMN session_epoch INTEGER DEFAULT 0",
  "ALTER TABLE users ADD COLUMN verify_reminder_at TEXT",
  "ALTER TABLE users ADD COLUMN spent_micros INTEGER DEFAULT 0",
  "ALTER TABLE api_keys ADD COLUMN spent_micros INTEGER DEFAULT 0",
];

// طابور الخصومات: بنكتب نيّة الخصم قبل الرد، وبنفضّيها بخصم ذرّي + سطر سجل في نفس الـbatch.
// لو السياق اتقطع في نص الستريم، الصف بيفضل هنا ويتخصم مع أول طلب جديد.
const CHARGE_DDL = [
  `CREATE TABLE IF NOT EXISTS pending_charges (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, key_id TEXT, model TEXT,
     prompt_tokens INTEGER NOT NULL DEFAULT 0, completion_tokens INTEGER NOT NULL DEFAULT 0,
     cost_micros INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL DEFAULT '', status INTEGER NOT NULL DEFAULT 200,
     latency_ms INTEGER NOT NULL DEFAULT 0, target_label TEXT NOT NULL DEFAULT '', attempts TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL, settled_at TEXT)`,
  "CREATE INDEX IF NOT EXISTS idx_pending_charges_user ON pending_charges(user_id, created_at)",
  `CREATE TABLE IF NOT EXISTS form_tokens (
     token TEXT PRIMARY KEY, user_id TEXT NOT NULL, purpose TEXT NOT NULL,
     created_at TEXT NOT NULL, used_at TEXT)`,
];

const SECURITY_DDL = [
  `CREATE TABLE IF NOT EXISTS login_fails (
     key TEXT PRIMARY KEY, count INTEGER DEFAULT 0, first_at TEXT, last_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
     key TEXT PRIMARY KEY, count INTEGER DEFAULT 0, window_start TEXT)`,
];

export async function applySchema(env) {
  const done = [];
  const safe = async (sql) => {
    try {
      await run(env, sql);
      done.push(sql.split("\n")[0].slice(0, 40));
    } catch (err) {
      done.push("تخطّي: " + sql.split("\n")[0].slice(0, 32));
      console.log("schema skip", sql.slice(0, 60), err && err.message);
    }
  };
  for (const sql of DDL) await safe(sql);
  for (const sql of BILLING_DDL) await safe(sql);
  for (const sql of ALTERS) await safe(sql);
  for (const sql of EMAIL_DDL) await safe(sql);
  for (const sql of DISCOVERY_DDL) await safe(sql);
  for (const sql of TARGETS_DDL) await safe(sql);
  for (const sql of COSTS_DDL) await safe(sql);
  for (const sql of HEALTH_DDL) await safe(sql);
  for (const sql of NOTIF_DDL) await safe(sql);
  for (const sql of SECURITY_DDL) await safe(sql);
  for (const sql of CHARGE_DDL) await safe(sql);
  for (const sql of TARGET_PRICE_ALTERS) await safe(sql);

  // بذر أسعار البيع: كل هدف لسه من غير سعر بياخد سعر الموديل المنشور اللي بيخدمه،
  // فمفيش فاتورة مستخدم بتتغير لحد ما الأدمن يعدّل بنفسه.
  if (await seedTargetPrices(env)) done.push("targets: أسعار البيع اتبذرت من سعر الموديل");

  // مرة واحدة: الطلبات القديمة اللي اتسجلت قبل ما نبدأ نسجّل تكلفة المزوّد بتتعلّم -1 (مش معروفة)
  // عشان ما تتحسبش «تكلفة صفر» وتبان أرباح وهمية في سجل الاستخدام.
  const costMarker = await one(env, "SELECT value FROM settings WHERE key = 'target_cost_known'");
  if (!costMarker) {
    await safe("UPDATE requests SET target_cost_micros = -1 WHERE target_cost_micros = 0");
    await run(env, "INSERT INTO settings (key, value) VALUES ('target_cost_known', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [nowIso()]);
    done.push("target_cost_known: الطلبات القديمة اتعلّمت مش معروفة");
  }

  // مرة واحدة: عدّادات المصروف التراكمية بتتبني من سجل الطلبات الموجود.
  const spentMarker = await one(env, "SELECT value FROM settings WHERE key = 'spent_backfill'");
  if (!spentMarker) {
    await safe("UPDATE users SET spent_micros = COALESCE((SELECT SUM(r.cost_micros) FROM requests r WHERE r.user_id = users.id), 0)");
    await safe("UPDATE api_keys SET spent_micros = COALESCE((SELECT SUM(r.cost_micros) FROM requests r WHERE r.key_id = api_keys.id), 0)");
    await run(env, "INSERT INTO settings (key, value) VALUES ('spent_backfill', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [nowIso()]);
    done.push("backfill: عدّادات المصروف");
  }

  // مرة واحدة بس: الحسابات اللي كانت موجودة قبل نظام التحقق بتتعامل كأنها متأكدة.
  const marker = await one(env, "SELECT value FROM settings WHERE key = 'email_verify_backfill'");
  if (!marker) {
    await run(env, "UPDATE users SET email_verified_at = COALESCE(created_at, ?) WHERE email_verified_at IS NULL", [nowIso()]);
    await run(env, "INSERT INTO settings (key, value) VALUES ('email_verify_backfill', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [nowIso()]);
    done.push("backfill: الحسابات القديمة اتأكدت");
  }
  for (const [name, label, description, sort] of SEED_FAMILIES) {
    await run(env, "INSERT OR IGNORE INTO families (name, label, description, sort_order, created_at) VALUES (?, ?, ?, ?, ?)", [
      name, label, description, sort, nowIso(),
    ]);
  }
  for (const [name, family, level, label, provider, upstream, description, caps, enabled, sort] of SEED_MODELS) {
    await run(
      env,
      `INSERT OR IGNORE INTO models (name, family, level, label, provider, upstream, description, capabilities, enabled, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, family, level, label, provider, upstream, description, JSON.stringify(caps), enabled, sort, nowIso()]
    );
  }
  return done;
}

export async function schemaStatus(env) {
  const rows = await all(env, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
  return rows.map((r) => r.name);
}
