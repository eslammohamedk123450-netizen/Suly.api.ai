-- أسعار الموديلات بالجنيه المصري لكل مليون توكن + طلبات الشحن.
-- الأسعار تبدأ فاضية (NULL) والمالك هو اللي بيحددها من لوحة التحكم.
CREATE TABLE IF NOT EXISTS models (
  name TEXT PRIMARY KEY,
  label TEXT,
  provider TEXT DEFAULT 'gemini',
  upstream TEXT,
  description TEXT,
  enabled INTEGER DEFAULT 1,
  price_in_egp REAL,
  price_out_egp REAL,
  sort_order INTEGER DEFAULT 0,
  updated_at TEXT
);

INSERT OR IGNORE INTO models (name, label, provider, upstream, description, enabled, sort_order)
VALUES ('suly-onyx', 'Suly Onyx', 'gemini', 'gemini-3.5-flash-lite', 'سريع ورخيص، مناسب للشات والمهام اليومية.', 1, 1);
INSERT OR IGNORE INTO models (name, label, provider, upstream, description, enabled, sort_order)
VALUES ('suly-apex', 'Suly Apex', 'gemini', 'gemini-3-flash-preview', 'أقوى في التحليل والكتابة الطويلة.', 1, 2);

CREATE TABLE IF NOT EXISTS topups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount_egp REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_topups_status ON topups(status, created_at);
