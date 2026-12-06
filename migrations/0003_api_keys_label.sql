-- مفاتيح متعددة لكل مستخدم: اسم/تسمية لكل مفتاح
ALTER TABLE api_keys ADD COLUMN label TEXT NOT NULL DEFAULT '';
