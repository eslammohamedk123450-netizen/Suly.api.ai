// مسار لوحة التحكم سرّي وقابل للتغيير من متغير بيئة. الافتراضي مش /admin.
const DEFAULT_ADMIN_PATH = "suly-console";

export function adminPath(env) {
  const raw = String((env && env.ADMIN_PATH) || DEFAULT_ADMIN_PATH)
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^A-Za-z0-9_-]/g, "");
  return "/" + (raw || DEFAULT_ADMIN_PATH);
}
