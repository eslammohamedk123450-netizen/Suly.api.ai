// إعدادات البوابة. أسعار الموديلات بتتحدد من لوحة التحكم بالجنيه المصري لكل مليون توكن.

export const APP_NAME = "Suly AI";
export const BRAND = "Suly Technologies";

export const DEFAULT_MODELS = [
  // بذرة أولية بس: أسماء الموديلات اللي بتظهر للمستخدم. الربط بمزوّد وموديل أصلي
  // بيتعمل من لوحة التحكم (جدول models / model_targets في D1) — مفيش أي اسم مزوّد في الكود.
  {
    name: "suly-onyx-3.0",
    label: "Suly Onyx",
    description: "سريع ورخيص، مناسب للشات والمهام اليومية.",
  },
  {
    name: "suly-apex-3.0",
    label: "Suly Apex",
    description: "أقوى في التحليل والكتابة الطويلة.",
  },
];

// القائمة دي بذرة أولية بس؛ المصدر الحقيقي هو جدول models في D1 (src/lib/models.js).

/** الموديل ليه سعر متحدد؟ (صفر أو ناقص = لسه متحددش) */
export function priced(model) {
  if (!model) return false;
  return Number(model.price_in) > 0 || Number(model.price_out) > 0;
}

export const DAY_TIMEZONE = "Africa/Cairo";

// كام جنيه مصري = ١ دولار رصيد. ده سعر البيع بتاعك (مش لازم يساوي سعر البنك)،
// وكل الصفحات اللي بتعرض فلوس بتقراه من هنا. غيّره في مكان واحد وبس — مفيش مكان تاني.
export const EGP_PER_USD = 58;

// باكدجات شحن الرصيد بالجنيه المصري. مفيش بوابة دفع: الطلب بيروح للأدمن يوافق عليه.
// أزرار سريعة بس — المبلغ حر: أي مبلغ بين TOPUP_MIN_EGP و TOPUP_MAX_EGP مقبول.
export const TOPUP_PACKAGES = [
  { id: "egp-50", egp: 50 },
  { id: "egp-100", egp: 100 },
  { id: "egp-200", egp: 200 },
  { id: "egp-500", egp: 500 },
  { id: "egp-1000", egp: 1000 },
];

// حدود مبلغ الشحن بالجنيه المصري — مكان واحد بس، وكل الرسائل والسطر في المودال بيقروا من هنا.
export const TOPUP_MIN_EGP = 5;
export const TOPUP_MAX_EGP = 30000;

// طرق التحويل اليدوي. المفاتيح بتتطابق مع إعدادات الأدمن (payinfo).
export const PAY_METHODS = [
  { key: "wallet", label: "محفظة إلكترونية", hint: "فودافون كاش أو أي محفظة موبايل" },
  { key: "instapay", label: "انستاباي", hint: "تحويل فوري من تطبيق بنكك" },
  { key: "bank", label: "تحويل بنكي", hint: "من حسابك البنكي لحساب الشركة" },
];

export function findTopupPackage(id) {
  return TOPUP_PACKAGES.find((p) => p.id === String(id || "")) || null;
}
