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

export const DAY_TIMEZONE = "Africa/Cairo";

// سعر تحويل العرض من الدولار (الحسابات الداخلية بالميكرو دولار) إلى الجنيه المصري.
// المصدر: البنك المركزي المصري، بيع 54.00 جنيه للدولار (المصري اليوم، 6 ديسمبر 2026).
// الرقم ده بيتغيّر من هنا وبس، وكل أرقام الموقع بتتحسب منه.
export const EGP_PER_USD = 54;
