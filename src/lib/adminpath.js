// مسار لوحة التحكم جاي من متغير بيئة سرّي (ADMIN_PATH) — مفيش مسار افتراضي في الكود،
// عشان لو السر مش متظبط اللوحة تقفل بدل ما تبقى على مسار معروف في مستودع عام.
export function adminPath(env) {
  const raw = String((env && env.ADMIN_PATH) || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^A-Za-z0-9_-]/g, "");
  if (raw.length < 12) return null;
  return "/" + raw;
}
