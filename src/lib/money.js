import { DAY_TIMEZONE, EGP_PER_USD } from "../config.js";
import { one } from "./db.js";

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: DAY_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** اليوم بتوقيت القاهرة بصيغة YYYY-MM-DD */
export function cairoDay(date = new Date()) {
  const parts = fmt.formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** تنسيق الميكرو دولار إلى نص بالدولار */
export function fmtUsd(micros, digits = 4) {
  const n = (Number(micros) || 0) / 1e6;
  return n.toFixed(digits);
}

/** تحويل مدخلات المستخدم (دولار) إلى ميكرو، بحد أدنى */
export function dollarsToMicros(input) {
  const n = Number(String(input ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n === 0) return 0;
  return Math.round(n * 1e6);
}

/** تحويل مبلغ بالجنيه (مدخلات الأدمن) إلى ميكرو دولار */
export function egpToMicros(input) {
  const n = Number(String(input ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n === 0) return 0;
  return Math.round((n / RATE) * 1e6);
}

/** تنسيق تلقائي: يبيّن تكاليف الكسور الصغيرة بدقة كافية (الطلب الواحد بيكلّف أجزاء من السنت) */
export function fmtUsdAuto(micros) {
  const n = (Number(micros) || 0) / 1e6;
  if (n === 0) return "0.00";
  const a = Math.abs(n);
  if (a >= 1) return n.toFixed(2);
  return n.toFixed(6);
}

/** تحويل ميكرو دولار إلى جنيه (عرض فقط؛ الحساب الداخلي بيفضل بالدولار) */
export function usdMicrosToEgp(micros) {
  return ((Number(micros) || 0) / 1e6) * RATE;
}

/** نص بالجنيه المصري، من غير رمز العملة */
export function fmtEgpNumber(micros, digits = 2) {
  const n = usdMicrosToEgp(micros);
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** نص بالجنيه المصري + العملة */
export function fmtEgp(micros, digits = 2) {
  return `${fmtEgpNumber(micros, digits)} ج.م`;
}

/** عرض تلقائي بالجنيه: دقة أكتر للكسور الصغيرة جدًا (تكلفة الطلب الواحد) */
export function fmtEgpAuto(micros) {
  const n = usdMicrosToEgp(micros);
  if (!n) return "0.00 ج.م";
  const a = Math.abs(n);
  if (a >= 1000) return `${n.toLocaleString("en-US", { maximumFractionDigits: 0 })} ج.م`;
  if (a >= 1) return `${n.toFixed(2)} ج.م`;
  if (a >= 0.01) return `${n.toFixed(4)} ج.م`;
  return `${n.toFixed(6)} ج.م`;
}

/** الافتراضي في src/config.js، والأدمن بيغيّره من الإعدادات (settings: usd_to_egp). */
export const DEFAULT_EGP_PER_USD = EGP_PER_USD;

let RATE = EGP_PER_USD;
let RATE_AT = 0;

/** بيقرا سعر التحويل من الإعدادات مرة كل 30 ثانية، وبيرجع السعر الحالي. */
export async function refreshEgpRate(env) {
  if (Date.now() - RATE_AT < 30000) return RATE;
  try {
    const row = await one(env, "SELECT value FROM settings WHERE key = 'usd_to_egp'");
    const n = Number(row && row.value);
    if (Number.isFinite(n) && n > 0) RATE = n;
  } catch {
    // الجدول لسه ما اتعملش
  }
  RATE_AT = Date.now();
  return RATE;
}

export function setEgpRate(n) {
  const v = Number(n);
  if (Number.isFinite(v) && v > 0) {
    RATE = v;
    RATE_AT = Date.now();
  }
  return RATE;
}

export function egpRate() {
  return RATE;
}

/** ميكرو دولار → جنيه مصري */
export function microsToEgp(micros, rate = RATE) {
  const r = Number(rate) > 0 ? Number(rate) : RATE;
  return ((Number(micros) || 0) / 1e6) * r;
}

function egpDigits(n) {
  if (!Number.isFinite(n) || n === 0) return "0.00";
  const a = Math.abs(n);
  if (a >= 1) return n.toFixed(2);
  if (a >= 0.01) return n.toFixed(3);
  if (a >= 0.0001) return n.toFixed(4);
  return n.toFixed(6);
}

/** تنسيق مبلغ بالجنيه المصري بسعر تحويل صريح — دقة كافية لتكلفة الطلب الواحد */
export function fmtEgpR(micros, rate = RATE) {
  return egpDigits(microsToEgp(micros, rate)) + " ج.م";
}

export function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (v >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return String(v);
}

// ---------- الجنيه المصري ----------
// الرصيد بيتحسب ويتخزن بالميكرو دولار زي الأول، والجنيه بيبقى وش العرض بس.

/** مبلغ جنيه صحيح (زي أسعار الباكدجات) → نص */
export function fmtEgpRaw(egp) {
  return (Number(egp) || 0).toLocaleString("en-US");
}

// ---------- التوقيت ----------
const WHEN_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: DAY_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  // من غير second الصيغة الغنية كانت بتطلع "16:16:" بترقيم ناقص
  second: "2-digit",
  hourCycle: "h23",
});

/** ISO (UTC) → "YYYY-MM-DD" بتوقيت القاهرة */
export function fmtDay(iso) {
  return fmtWhen(iso).split(" ")[0] || "";
}

/** ISO (UTC) → "YYYY-MM-DD HH:mm:ss" بتوقيت القاهرة */
export function fmtWhenSeconds(iso) {
  const d = new Date(String(iso || ""));
  if (Number.isNaN(d.getTime())) return "";
  const parts = WHEN_FMT.formatToParts(d);
  const g = (t) => parts.find((p) => p.type === t)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}:${g("second")}`;
}

/** ISO (UTC) → "YYYY-MM-DD HH:mm" بتوقيت القاهرة */
export function fmtWhen(iso) {
  const d = new Date(String(iso || ""));
  if (Number.isNaN(d.getTime())) return "";
  const parts = WHEN_FMT.formatToParts(d);
  const g = (t) => parts.find((p) => p.type === t)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}
