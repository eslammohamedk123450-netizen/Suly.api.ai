// شكل عرض المفتاح: sk-suly- + أول حرفين من الجزء العشوائي + قناع + آخر ٣ حروف.
// المفتاح الكامل بيظهر مرة واحدة بس وقت الإنشاء.
export function maskKey(row) {
  const p = String((row && row.key_prefix) || "");
  const l4 = String((row && row.key_last4) || "");
  // مفاتيح قديمة من غير آخر ٣ حروف محفوظة: بتفضل بشكلها القديم — الحروف مش موجودة ومش بنخترعها.
  if (l4.length < 3) return "sk-••••••";
  const tail = l4.slice(-3);
  if (p.startsWith("sk-suly-") && p.length >= 10) return `sk-suly-${p.slice(8, 10)}•••${tail}`;
  if (!p) return `sk-•••${tail}`;
  return `${p.slice(0, 3)}•••${tail}`;
}
