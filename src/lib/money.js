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

export function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (v >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return String(v);
}
