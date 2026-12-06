// إعدادات البوابة. كل الأسعار بالميكرو دولار لكل مليون توكن (1 دولار = 1,000,000).

export const APP_NAME = "Suly.Api.Ai";
export const BRAND = "Suly Technology";

export const DEFAULT_MODELS = [
  {
    name: "suly-1",
    label: "Suly 1",
    provider: "gemini",
    upstream: "gemini-2.5-flash",
    price_in: 300000,
    price_out: 2500000,
    description: "سريع ورخيص، مناسب للشات والمهام اليومية.",
  },
  {
    name: "suly-1-pro",
    label: "Suly 1 Pro",
    provider: "gemini",
    upstream: "gemini-2.5-pro",
    price_in: 1250000,
    price_out: 10000000,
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
