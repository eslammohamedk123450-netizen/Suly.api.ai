// كلمات المرور والجلسات ومفاتيح الـ API — كلها على WebCrypto

const enc = new TextEncoder();

function b64(buf) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64url(buf) {
  return b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Workers caps PBKDF2 at 100000 iterations.
const PBKDF2_ITER = 100000;

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITER, hash: "SHA-256" },
    key,
    256
  );
  return `pbkdf2$${PBKDF2_ITER}$${b64(salt)}$${b64(bits)}`;
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, iterStr, saltB64, hashB64] = String(stored).split("$");
    if (scheme !== "pbkdf2") return false;
    const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: Number(iterStr), hash: "SHA-256" },
      key,
      256
    );
    return b64(bits) === hashB64;
  } catch {
    return false;
  }
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacKey(secret) {
  return await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

/** جلسة موقّعة: uid.exp.epoch.sig — الـepoch بيسمح بإلغاء كل جلسات الحساب مرة واحدة */
export async function signSession(secret, userId, epoch = 0, ttlSeconds = 60 * 60 * 24 * 14) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const ep = Number(epoch) || 0;
  const payload = `${userId}.${exp}.${ep}`;
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function verifySession(secret, value) {
  if (!value) return null;
  const parts = String(value).split(".");
  if (parts.length !== 4) return null;
  const [uid, expStr, epStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
  const key = await hmacKey(secret);
  const ok = await crypto.subtle.verify("HMAC", key, unb64url(sig), enc.encode(`${uid}.${expStr}.${epStr}`));
  return ok ? { uid, epoch: Number(epStr) || 0 } : null;
}

const KEY_ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateApiKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(40));
  let body = "";
  for (const b of bytes) body += KEY_ALPHABET[b % KEY_ALPHABET.length];
  const plain = `sk-suly-${body}`;
  return { plain, prefix: plain.slice(0, 16), last4: plain.slice(-4) };
}

export function randomCode(len = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}
