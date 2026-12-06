import { DAY_TIMEZONE } from "../config.js";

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

/** تكلفة طلب بالميكرو دولار */
export function costMicros(model, promptTokens, completionTokens) {
  const pin = (Number(promptTokens) || 0) * (Number(model.price_in) || 0) / 1e6;
  const pout = (Number(completionTokens) || 0) * (Number(model.price_out) || 0) / 1e6;
  return Math.max(0, Math.round(pin + pout));
}

/** تحويل مدخلات المستخدم (دولار) إلى ميكرو، بحد أدنى */
export function dollarsToMicros(input) {
  const n = Number(String(input ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n === 0) return 0;
  return Math.round(n * 1e6);
}

/** تنسيق تلقائي: يبيّن تكاليف الكسور الصغيرة بدقة كافية (الطلب الواحد بيكلّف أجزاء من السنت) */
export function fmtUsdAuto(micros) {
  const n = (Number(micros) || 0) / 1e6;
  if (n === 0) return "0.00";
  const a = Math.abs(n);
  if (a >= 1) return n.toFixed(2);
  return n.toFixed(6);
}

/** سعر تحويل الدولار للجنيه المصري. الافتراضي من البنك المركزي (بيع ٥٤.٠٠ جنيه للدولار، ٦ ديسمبر ٢٠٢٦). */
export const DEFAULT_EGP_PER_USD = 54;

export function egpRate(env) {
  const n = Number(env && env.EGP_PER_USD);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_EGP_PER_USD;
}

/** ميكرو دولار → جنيه مصري */
export function microsToEgp(micros, rate = DEFAULT_EGP_PER_USD) {
  const r = Number(rate) > 0 ? Number(rate) : DEFAULT_EGP_PER_USD;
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

/** تنسيق مبلغ بالجنيه المصري — دقة كافية لتكلفة الطلب الواحد (أجزاء من القرش) */
export function fmtEgp(micros, rate = DEFAULT_EGP_PER_USD) {
  return egpDigits(microsToEgp(micros, rate)) + " ج.م";
}

export function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (v >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return String(v);
}
