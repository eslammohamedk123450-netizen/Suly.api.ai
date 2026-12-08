-- سعر بيع لكل نموذج عند المزوّد (target) بالجنيه لكل مليون توكن،
-- وتسجيل الهدف اللي رد فعلًا في كل طلب عشان الفاتورة تبقى قابلة للمراجعة.
--
-- الافتراضي: كل هدف لسه من غير سعر بياخد سعر الموديل المنشور اللي بيخدمه،
-- يعني مفيش فاتورة مستخدم بتتغير لحد ما الأدمن يعدّل بنفسه.

ALTER TABLE model_targets ADD COLUMN sell_in_egp REAL;
ALTER TABLE model_targets ADD COLUMN sell_out_egp REAL;
ALTER TABLE requests ADD COLUMN target_id TEXT;
ALTER TABLE pending_charges ADD COLUMN target_id TEXT;
CREATE INDEX IF NOT EXISTS idx_requests_target ON requests(target_id);

UPDATE model_targets SET
  sell_in_egp = COALESCE(sell_in_egp, (SELECT m.price_in_egp FROM models m WHERE m.name = model_targets.model_name)),
  sell_out_egp = COALESCE(sell_out_egp, (SELECT m.price_out_egp FROM models m WHERE m.name = model_targets.model_name))
WHERE sell_in_egp IS NULL OR sell_out_egp IS NULL;
