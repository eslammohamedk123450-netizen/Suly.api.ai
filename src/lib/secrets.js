// تشفير أسرار المزوّدين (مفاتيح الـ API) قبل تخزينها في D1.
// المفتاح بيتشتق من SESSION_SECRET، ومحدش يقدر يقرا المفتاح الأصلي بعد الحفظ.
const enc = new TextEncoder();

async function keyFor(env) {
  const base = env.SECRETS_KEY || env.SESSION_SECRET || "dev-only-insecure-secret";
  const digest = await crypto.subtle.digest("SHA-256", enc.encode("suly-secrets:" + base));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function b64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function unb64(str) {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

export async function encryptSecret(env, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(env), enc.encode(String(plain)));
  return b64(iv) + "." + b64(ct);
}

export async function decryptSecret(env, blob) {
  const [ivPart, ctPart] = String(blob || "").split(".");
  if (!ivPart || !ctPart) throw new Error("secret blob invalid");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(ivPart) }, await keyFor(env), unb64(ctPart));
  return new TextDecoder().decode(pt);
}

/** أول ٦ حروف للعرض بس، مش المفتاح نفسه */
export function keyHint(plain) {
  const s = String(plain || "");
  if (s.length <= 8) return "••••";
  return s.slice(0, 4) + "••••" + s.slice(-4);
}
