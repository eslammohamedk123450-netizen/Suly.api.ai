-- ربط الحسابات بحساب جوجل
ALTER TABLE users ADD COLUMN google_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google ON users(google_id);
