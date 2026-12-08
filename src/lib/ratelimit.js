// حدود الاستخدام: دلو توكنز لكل مفتاح/حساب + عدّاد طلبات شغالة في نفس اللحظة.
// العدّاد في D1 (مش في الذاكرة) عشان يفضل شغال بين نسخ الـ Worker المختلفة.

import { one } from "./db.js";

/** السقف اليومي للمستخدم على الموديل المجاني. بيتظبط من اللوحة (settings.free_daily_cap). */
export async function freeDailyCap(env) {
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'free_daily_cap'");
    const n = Number(row && row.value);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  } catch {}
  return 300;
}

function num(v, d) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
}

/** حدود قابلة للتظبيط من متغيرات البيئة، والقيم الافتراضية معقولة للاستخدام العادي. */
export function apiLimits(env) {
  const e = env || {};
  return {
    perMinute: num(e.RL_PER_MIN, 120),
    inflight: num(e.RL_INFLIGHT, 20),
    maxBodyBytes: num(e.MAX_BODY_BYTES, 1_000_000),
    promptTokenCap: num(e.PROMPT_TOKEN_CAP, 50_000),
    maxOutputTokens: num(e.MAX_OUTPUT_TOKENS, 8_192),
  };
}

/**
 * عدّاد نافذة ثابتة (دقيقة): INSERT ... ON CONFLICT DO UPDATE ... RETURNING count
 * عملية واحدة ذرّية، فمفيش سباق بين طلبين في نفس اللحظة.
 * بيرجع { ok, used, limit, retryAfter }.
 */
export async function takeRateToken(env, bucket, limit, windowSec = 60) {
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const w = Math.floor(now / windowMs);
  const key = `${bucket}:${w}`;
  const retryAfter = Math.max(1, Math.ceil(((w + 1) * windowMs - now) / 1000));
  try {
    const res = await env.DB.prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`
    )
      .bind(key, String(w))
      .all();
    const used = Number((res?.results && res.results[0] && res.results[0].count) || 1);
    // تنظيف النوافذ القديمة من وقت للتاني (1 من كل 50 طلب) عشان الجدول مايكبرش.
    if (Math.random() < 0.02) {
      try {
        await env.DB.prepare("DELETE FROM rate_limits WHERE key LIKE ? AND window_start < ?")
          .bind(`${bucket}:%`, String(w - 5))
          .run();
      } catch {}
    }
    return { ok: used <= limit, used, limit, retryAfter };
  } catch (err) {
    // لو الجدول مش موجود أو D1 اتعطل: مش بنقفل الخدمة على المستخدم — بنكمل ونطبع الخطأ.
    console.log("rate-limit-skip", String(err && err.message ? err.message : err).slice(0, 160));
    return { ok: true, used: 0, limit, retryAfter: 0 };
  }
}

// عدّاد الطلبات الشغالة في نفس اللحظة — لكل نسخة Worker، ومربوط بالمفتاح أو الحساب.
const inflight = new Map();

export function enterFlight(key) {
  const n = (inflight.get(key) || 0) + 1;
  inflight.set(key, n);
  return n;
}

export function leaveFlight(key) {
  const n = (inflight.get(key) || 1) - 1;
  if (n <= 0) inflight.delete(key);
  else inflight.set(key, n);
}

export function flightCount(key) {
  return inflight.get(key) || 0;
}

/** تقدير عدد توكنز النص: الحروف اللاتينية ~4 لكل توكن، والعربي ~1.7 لكل توكن. */
export function estimateTokens(text) {
  let ascii = 0;
  let other = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 128) ascii++;
    else other++;
  }
  return Math.max(1, Math.ceil(ascii / 4 + other / 1.7));
}
