-- ربط كل طلب بالمفتاح اللي اتنفذ بيه (عشان إحصاءات كل مفتاح)
ALTER TABLE requests ADD COLUMN key_id TEXT;
CREATE INDEX IF NOT EXISTS idx_requests_key ON requests(key_id);
