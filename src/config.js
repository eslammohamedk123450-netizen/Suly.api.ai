// إعدادات البوابة. أسعار الموديلات بتتحدد من لوحة التحكم بالجنيه المصري لكل مليون توكن.

export const APP_NAME = "Suly AI";
export const BRAND = "Suly Technology";

export const DEFAULT_MODELS = [
  {
    name: "suly-onyx-3.0",
    label: "Suly Onyx",
    provider: "gemini",
    upstream: "gemini-3.5-flash-lite",
    description: "سريع ورخيص، مناسب للشات والمهام اليومية.",
  },
  {
    name: "suly-apex-3.0",
    label: "Suly Apex",
    provider: "gemini",
    upstream: "gemini-3-flash-preview",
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
// وكل الصفحات اللي بتعرض فلوس بتقراه من هنا. غيّره في مكان واحد وبس.
// المرجع وقت الكتابة: البنك المركزي المصري حوالي ٥٣.٨٦ شرا / ٥٤.٠٠ بيع للدولار (ديسمبر ٢٠٢٦).
export const EGP_PER_USD = 54;

// باكدجات شحن الرصيد بالجنيه المصري. مفيش بوابة دفع: الطلب بيروح للأدمن يوافق عليه.
export const TOPUP_PACKAGES = [
  { id: "egp-100", egp: 100 },
  { id: "egp-250", egp: 250 },
  { id: "egp-500", egp: 500 },
  { id: "egp-1000", egp: 1000 },
];

export function findTopupPackage(id) {
  return TOPUP_PACKAGES.find((p) => p.id === String(id || "")) || null;
}
