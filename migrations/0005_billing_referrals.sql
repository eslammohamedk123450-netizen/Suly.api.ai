-- شحن الرصيد: طلب شحن بالجنيه المصري بيوافق عليه الأدمن
-- مفيش بوابة دفع: الطلب بيتسجل معلق، والأدمن بيوافق أو يرفض، والموافقة بتضيف الرصيد.
CREATE TABLE IF NOT EXISTS topup_requests (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id    TEXT NOT NULL DEFAULT '',
  amount_egp    INTEGER NOT NULL,               -- المبلغ بالجنيه المصري (عدد صحيح)
  credit_micros INTEGER NOT NULL DEFAULT 0,     -- اللي هيتضاف للرصيد (ميكرو دولار) محسوب وقت الطلب
  status        TEXT NOT NULL DEFAULT 'pending',-- pending | approved | rejected | canceled
  decided_by    TEXT,
  decided_at    TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_topup_user ON topup_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_topup_status ON topup_requests(status, created_at DESC);

-- كود الدعوة الشخصي موجود بالفعل في invite_codes.owner_id (0004)،
-- وعدد اللي انضموا بيتحسب من users.invite_code، فمفيش جدول زيادة للدعوات.
CREATE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code);
