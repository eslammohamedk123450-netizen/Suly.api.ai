-- التحقق من البريد وأكواد الاستعادة، والنسخ الاحتياطية اليومية.
-- بتتطبق من نفس الزرار اللي في /admin/settings (applySchema) عشان محتاجينها idempotent.

ALTER TABLE users ADD COLUMN email_verified_at TEXT;

CREATE TABLE IF NOT EXISTS email_codes (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  email       TEXT NOT NULL,
  purpose     TEXT NOT NULL,              -- verify | reset
  code_hash   TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  ip          TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  reason      TEXT
);
CREATE INDEX IF NOT EXISTS idx_email_codes_user ON email_codes(user_id, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_codes_ip ON email_codes(ip, created_at DESC);

CREATE TABLE IF NOT EXISTS backups (
  id         TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  tables     TEXT NOT NULL DEFAULT '[]',
  bytes      INTEGER NOT NULL DEFAULT 0,
  parts      INTEGER NOT NULL DEFAULT 0,
  reason     TEXT NOT NULL DEFAULT 'cron'
);

CREATE TABLE IF NOT EXISTS backup_chunks (
  backup_id TEXT NOT NULL,
  seq       INTEGER NOT NULL,
  data      TEXT NOT NULL,
  PRIMARY KEY (backup_id, seq)
);
