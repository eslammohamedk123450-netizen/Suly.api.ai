-- كود دعوة شخصي لكل مستخدم + مفتاح فتح التسجيل للكل
ALTER TABLE invite_codes ADD COLUMN owner_id TEXT;
CREATE INDEX IF NOT EXISTS idx_invite_owner ON invite_codes(owner_id);
INSERT OR IGNORE INTO settings (key, value) VALUES ('signup_open', '0');
