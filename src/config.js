// إعدادات البوابة. كل الأسعار بالميكرو دولار لكل مليون توكن (1 دولار = 1,000,000).

export const APP_NAME = "Suly AI";
export const BRAND = "Suly Technology";

export const DEFAULT_MODELS = [
  {
    name: "suly-onyx",
    label: "Suly Onyx",
    provider: "gemini",
    upstream: "gemini-3.5-flash-lite",
    price_in: 300000,
    price_out: 2500000,
    description: "سريع ورخيص، مناسب للشات والمهام اليومية.",
  },
  {
    name: "suly-apex",
    label: "Suly Apex",
    provider: "gemini",
    upstream: "gemini-3-flash-preview",
    price_in: 500000,
    price_out: 3000000,
    description: "أقوى في التحليل والكتابة الطويلة.",
  },
];

// يمكن استبدال القائمة كاملة من متغير البيئة MODEL_MAP (نص JSON بنفس الشكل).
export function models(env) {
  if (env && env.MODEL_MAP) {
    try {
      const parsed = JSON.parse(env.MODEL_MAP);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) {
      // إعداد غير صالح: نكمل بالقائمة الافتراضية
    }
  }
  return DEFAULT_MODELS;
}

export function findModel(env, name) {
  return models(env).find((m) => m.name === name) || null;
}

export const DAY_TIMEZONE = "Africa/Cairo";
