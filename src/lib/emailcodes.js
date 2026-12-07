// أكواد البريد: تحقق عند التسجيل + استعادة كلمة السر.
// الكود ٦ أرقام، بيتخزن مُشفّر (SHA-256 مع معرّف الصف)، عمره ١٠ دقايق، مرة واحدة،
// ٥ محاولات وبعدها يموت، وإعادة الإرسال كل ٦٠ ثانية بحد أقصى لكل بريد ولكل IP.
import { one, run, newId, nowIso } from "./db.js";
import { sha256Hex } from "./auth.js";

export const CODE_TTL_SECONDS = 10 * 60;
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_EMAIL_HOUR = 3;
export const MAX_CODES_PER_IP_HOUR = 10;

function sixDigits() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1000000).padStart(6, "0");
}

async function codeHash(id, code) {
  return await sha256Hex(`${id}:${String(code).trim()}`);
}

const iso = (ms) => new Date(ms).toISOString();

/**
 * يصدر كود جديد. بيرجع { ok, code, id, expiresAt } أو { ok:false, error, wait }.
 * error: cooldown | too_many | insert_failed
 */
export async function issueCode(env, { user, purpose, ip = "", email = "" }) {
  const now = Date.now();
  const last = await one(
    env,
    "SELECT created_at FROM email_codes WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1",
    [user.id, purpose]
  );
  if (last) {
    const age = Math.floor((now - Date.parse(last.created_at)) / 1000);
    if (age >= 0 && age < RESEND_COOLDOWN_SECONDS) {
      return { ok: false, error: "cooldown", wait: RESEND_COOLDOWN_SECONDS - age };
    }
  }
  const since = iso(now - 60 * 60 * 1000);
  const perEmail = await one(env, "SELECT COUNT(*) AS c FROM email_codes WHERE user_id = ? AND created_at >= ?", [user.id, since]);
  if ((perEmail?.c || 0) >= MAX_CODES_PER_EMAIL_HOUR) return { ok: false, error: "too_many", wait: 900 };
  if (ip) {
    const perIp = await one(env, "SELECT COUNT(*) AS c FROM email_codes WHERE ip = ? AND created_at >= ?", [ip, since]);
    if ((perIp?.c || 0) >= MAX_CODES_PER_IP_HOUR) return { ok: false, error: "too_many", wait: 900 };
  }

  const id = newId("cod_");
  const code = sixDigits();
  const created = iso(now);
  const expires = iso(now + CODE_TTL_SECONDS * 1000);
  await run(env, "UPDATE email_codes SET used_at = ?, reason = 'superseded' WHERE user_id = ? AND purpose = ? AND used_at IS NULL", [
    created,
    user.id,
    purpose,
  ]);
  await run(
    env,
    "INSERT INTO email_codes (id, user_id, email, purpose, code_hash, attempts, ip, created_at, expires_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)",
    [id, user.id, email || user.email, purpose, await codeHash(id, code), ip, created, expires]
  );
  return { ok: true, code, id, expiresAt: expires };
}

/**
 * يتحقق من الكود. بيرجع { ok:true } أو { ok:false, error }،
 * error: no_code | expired | bad_code | too_many_attempts
 */
export async function verifyCode(env, { user, purpose, code }) {
  const row = await one(
    env,
    "SELECT * FROM email_codes WHERE user_id = ? AND purpose = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1",
    [user.id, purpose]
  );
  if (!row) return { ok: false, error: "no_code" };
  if (Date.parse(row.expires_at) <= Date.now()) {
    await run(env, "UPDATE email_codes SET used_at = ?, reason = 'expired' WHERE id = ?", [nowIso(), row.id]);
    return { ok: false, error: "expired" };
  }
  if ((row.attempts || 0) >= MAX_ATTEMPTS) {
    await run(env, "UPDATE email_codes SET used_at = ?, reason = 'attempts' WHERE id = ?", [nowIso(), row.id]);
    return { ok: false, error: "too_many_attempts" };
  }
  const match = (await codeHash(row.id, code)) === row.code_hash;
  if (!match) {
    const attempts = (row.attempts || 0) + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await run(env, "UPDATE email_codes SET attempts = ?, used_at = ?, reason = 'attempts' WHERE id = ?", [attempts, nowIso(), row.id]);
      return { ok: false, error: "too_many_attempts" };
    }
    await run(env, "UPDATE email_codes SET attempts = ? WHERE id = ?", [attempts, row.id]);
    return { ok: false, error: "bad_code", attemptsLeft: MAX_ATTEMPTS - attempts };
  }
  await run(env, "UPDATE email_codes SET used_at = ?, reason = 'used' WHERE id = ?", [nowIso(), row.id]);
  return { ok: true };
}

/** ثواني لحد ما يسمح بإعادة الإرسال (٠ = مسموح) */
export async function cooldownLeft(env, userId, purpose) {
  const last = await one(
    env,
    "SELECT created_at FROM email_codes WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1",
    [userId, purpose]
  );
  if (!last) return 0;
  const age = Math.floor((Date.now() - Date.parse(last.created_at)) / 1000);
  if (age < 0) return 0;
  return Math.max(0, RESEND_COOLDOWN_SECONDS - age);
}
