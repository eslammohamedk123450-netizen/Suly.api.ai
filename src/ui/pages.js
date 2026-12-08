import { shell, flashFromUrl, codeBlock } from "./layout.js";
import { maskKey } from "../lib/keys.js";
import { escapeHtml } from "../lib/http.js";
import { fmtUsd, fmtUsdAuto, fmtEgp, fmtEgpNumber, fmtEgpAuto, fmtEgpRaw, fmtWhen, fmtWhenSeconds, fmtDay, fmtTokens, egpRate } from "../lib/money.js";
import { APP_NAME, BRAND, PAY_METHODS, TOPUP_MIN_EGP, TOPUP_MAX_EGP } from "../config.js";
import { methodLabel } from "../lib/topups.js";
import { FAQ, ERRORS, ARTICLES, SUPPORT_EMAIL, SUPPORT_SUBJECT, mailtoUrl, articleBySlug } from "./help.js";
import { MD_JS, MD_CSS } from "../lib/markdown.js";
import { NOTIF_KINDS, notifTarget } from "../lib/notif.js";
import { modelsLd, faqLd } from "../lib/seo.js";

const ICONS = {
  key: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="16" r="3.2"/><path d="M10.6 13.6 20 4.2"/><path d="M16.6 7.6l2.4 2.4"/><path d="M14 10.2l2.4 2.4"/></svg>',
  gauge: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4.2-4.6"/><circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>',
  model: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.2"/><path d="M12 12v8"/></svg>',
};

const ICON_KEY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="16" r="3.2"/><path d="M10.6 13.6 20 4.2"/><path d="M16.6 7.6l2.4 2.4"/><path d="M14 10.2l2.4 2.4"/></svg>';
const ICON_WALLET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/></svg>';
const ICON_CHART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 19V9M10 19V5M16 19v-6M21 19H3"/></svg>';
const ICON_BOLT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>';
const ICON_COIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5h4a1.5 1.5 0 0 1 0 3h-4"/></svg>';
const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/></svg>';
const ICON_BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 15V10a6 6 0 1 0-12 0v5l-1.6 2.2h15.2z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>';
const ICON_USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.6"/><path d="M4.6 20a7.4 7.4 0 0 1 14.8 0"/></svg>';
const ICON_GOOGLE = '<svg viewBox="0 0 24 24" fill="none"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285F4"/><path d="M12 22c2.7 0 4.9-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1a5.9 5.9 0 0 1-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34A853"/><path d="M6.4 14a6 6 0 0 1 0-3.8V7.6H3.1a10 10 0 0 0 0 8.9z" fill="#FBBC05"/><path d="M12 6.1c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.6l3.3 2.6A5.9 5.9 0 0 1 12 6.1z" fill="#EA4335"/></svg>';
const ICON_MAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.6 7.5 12 13l8.4-5.5"/></svg>';

export function landing({ models }) {
  const cards = models
    .map(
      (m) => `<div class="card feature">
        <div class="ico">${ICONS.model}</div>
        <h3>${escapeHtml(m.label)}</h3>
        <p class="small muted">${escapeHtml(m.description || "")}</p>
        <div class="mono small" style="color:#CFC6FF">${escapeHtml(m.name)}</div>
      </div>`
    )
    .join("");
  const freeOne = models.find((m) => m.freeNow);
  const freeLine = freeOne
    ? `<div class="flash ok" style="margin:14px 0 0">${escapeHtml(freeOne.label)} مجانية مؤقتًا للتطوير${freeOne.freeLabel ? ` لحد ${escapeHtml(freeOne.freeLabel)}` : ""} — اعمل حساب، خد مفتاحك على طول، وابدأ.</div>`
    : "";
  const priceRow = (m) => {
    const inP = Number(m.price_in_egp);
    const outP = Number(m.price_out_egp);
    const priced = Number.isFinite(inP) && inP > 0;
    const num = (v) => Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const cell = priced ? `${num(inP)} / ${num(outP)}` : "قريبًا";
    return `<tr><td>${escapeHtml(m.label)}<br><span class="mono small" dir="ltr" style="color:#5F6571">${escapeHtml(m.name)}</span></td><td class="mono" dir="ltr">${cell}</td></tr>`;
  };
  const faqById = Object.fromEntries(FAQ.map((f) => [f.id, f]));
  const landingFaq = [faqById["pay-egp"], faqById["no-sub"], faqById["cheapest"], faqById["key"], faqById["topup"], faqById["errors"]].filter(Boolean);
  const faqItems = landingFaq
    .map(
      (f) => `<details class="card" style="margin:0 0 10px">
      <summary style="cursor:pointer;font-weight:700">${escapeHtml(f.q)}</summary>
      <p class="small muted" style="margin:10px 0 0">${escapeHtml(f.a)}</p>
    </details>`
    )
    .join("");
  const body = `
  <section class="hero">
    <span class="pill">بوابة موديلات — ${escapeHtml(BRAND)}</span>
    <h1>وصول للموديلات<br>بمفاتيحك</h1>
    <p class="lead">سجّل، خُد مفتاح API، وابدأ تبعت طلباتك على موديلاتنا بأسماء ثابتة.</p>
    ${freeLine}
    <div class="cta">
      <a class="btn btn-primary" href="/signup">إنشاء حساب</a>
      <a class="btn" href="/docs">شوف التوثيق</a>
    </div>
  </section>
  <section class="card" style="margin-top:26px">
    <h2>إيه هي Suly AI؟</h2>
    <p>Suly AI بوابة موديلات ذكاء اصطناعي مصرية من ${escapeHtml(BRAND)}. بتوفّر لك موديلات Onyx وApex وNova بمفتاح واحد وعنوان واحد، بشكل طلب متوافق مع OpenAI — يعني نفس المكتبات والأدوات اللي بتستخدمها بتشتغل من غير تغيير، بس العنوان بيبقى <span class="mono" dir="ltr">https://api.suly.cloud/v1</span>.</p>
    <p>الأسعار بالجنيه المصري لكل مليون توكن (إدخال وإخراج منفصلين)، والشحن من محفظة إلكترونية بعد مراجعة الإيصال. مفيش كارت أجنبي، ومفيش مفاجآت في الفاتورة: كل طلب ناجح بيتخصم بسعره المعلن، والاستهلاك بيظهر لحظة بلحظة في صفحة الاستخدام.</p>
    <p class="small muted" dir="ltr" style="text-align:left">Suly AI is an Egyptian AI model gateway by ${escapeHtml(BRAND)}. It serves the Onyx, Apex and Nova model families through an OpenAI-compatible API, priced in Egyptian pounds (EGP) per 1M tokens, with wallet top-ups instead of foreign cards.</p>
  </section>
  <section style="margin-top:26px">
    <div class="sec-title"><h2>الموديلات المتاحة</h2><a href="/docs" class="small">التوثيق الكامل</a></div>
    <div class="grid c2">${cards}</div>
  </section>
  <section class="card" style="margin-top:14px">
    <h2>الدفع بالجنيه المصري</h2>
    <p>مفيش اشتراك شهري ومفيش تجديد تلقائي ومفيش كارت أجنبي: بتحوّل رصيد بالجنيه من محفظة إلكترونية (فودافون كاش أو أي محفظة موبايل) أو انستاباي أو تحويل بنكي، وترفع صورة التحويل، والرصيد بيتضاف بعد المراجعة. أقل شحن 5 جنيه، وأقصى مبلغ 30,000 جنيه، والرصيد مش بينتهي.</p>
    <p class="small muted" style="margin:10px 0 0">لو بتدوّر على بوابة ذكاء اصطناعي بتتقبل الدفع بالجنيه المصري، أو على أرخص موديل بالجنيه لكل مليون توكن — الأسعار كلها معلنة في الجدول اللي تحت قبل ما تشحن أي مبلغ.</p>
  </section>
  <section style="margin-top:26px" id="prices">
    <div class="sec-title"><h2>الأسعار لكل مليون توكن</h2><a href="/billing" class="small">الشحن والرصيد</a></div>
    <div class="card">
      <table style="min-width:0">
        <thead><tr><th>الموديل</th><th>السعر (ج.م / 1M توكن)</th></tr></thead>
        <tbody>${models.map(priceRow).join("")}</tbody>
      </table>
      <p class="small muted" style="margin:12px 0 0">السعر بالجنيه المصري لكل مليون توكن، بيتخصم من الرصيد بعد كل طلب ناجح. الموديلات اللي مش متسعّرة مش بتشتغل لحد ما يتحدد سعرها.</p>
    </div>
  </section>
  <section style="margin-top:26px">
    <div class="sec-title"><h2>إزاي أستخدم موديل عربي؟</h2><a href="/guide" class="small">دليل الربط</a></div>
    <div class="card">
      <p style="margin:0 0 10px">اتنين وأربعين حرف عربي بيتحسبوا تقريبًا ١٢ توكن. اطلب من الموديل يرد بالعربي في رسالة النظام، واستخدم موديل سريع زي Onyx 3.0 في الشغل اليومي، وApex لما تحتاج تحليل أو كتابة طويلة.</p>
      <ol class="small" style="margin:0;padding-inline-start:20px;line-height:2">
        <li>اعمل حساب على <a href="/signup">/signup</a> وفعّل الإيميل.</li>
        <li>اعمل مفتاح من <a href="/keys">صفحة المفاتيح</a> (بيظهر مرة واحدة، بيبدأ بـ <span class="mono" dir="ltr">sk-suly-</span>).</li>
        <li>ابعت أول طلب على <span class="mono" dir="ltr">POST /v1/chat/completions</span> بالمفتاح في الهيدر — الأمثلة في <a href="/docs">التوثيق</a>.</li>
      </ol>
    </div>
  </section>
  <section style="margin-top:26px">
    <div class="sec-title"><h2>أسئلة شائعة</h2><a href="/support" class="small">كل الأسئلة</a></div>
    ${faqItems}
  </section>`;
  return shell({
    title: "بوابة موديلات ذكاء اصطناعي مصرية",
    body,
    path: "/",
    description: "Suly AI بوابة موديلات ذكاء اصطناعي مصرية من سولي تكنولوجي: موديلات Onyx وApex وNova عبر واجهة متوافقة مع OpenAI، بأسعار وشحن بالجنيه المصري.",
    seo: { jsonLd: [faqLd(), ...modelsLd(models)] },
  });
}

export function setupPage({ error = "" } = {}) {
  const body = `
  <div style="max-width:520px;margin:20px auto">
    <h1>إعداد أول حساب</h1>
    <p class="muted">الصفحة دي بتظهر مرة واحدة بس، ولحد ما يبقى فيه حساب واحد في النظام.</p>
    ${error ? `<div class="flash err">${escapeHtml(error)}</div>` : ""}
    <div class="card">
      <form method="post" action="/setup">
        <label for="name">الاسم</label>
        <input id="name" name="name" placeholder="اسمك">
        <label for="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <label for="password">كلمة المرور</label>
        <input id="password" name="password" type="password" placeholder="١٠ أحرف على الأقل" autocomplete="new-password" required>
        <label for="setup_token">رمز الإعداد (لو مُفعّل على السيرفر)</label>
        <input id="setup_token" name="setup_token" placeholder="اختياري" dir="ltr" style="text-align:left">
        <div style="margin-top:20px"><button class="btn btn-primary" type="submit" style="width:100%">إنشاء الحساب</button></div>
      </form>
    </div>
  </div>`;
  return shell({ title: "إعداد", body, showNav: false });
}

export function dashboardPage({ user, keys = [], todaySpend, totals, recent = [], models = [], daily = [], hourly = [], rate = 60, baseUrl = "", newKey = null, flash = "", monthTokens = 0, weekRequests = 0, lastTopup = null, unread = 0 }) {
  const activeKeys = keys.filter((k) => k.status === "active" && !(k.expires_at && Date.parse(k.expires_at) <= Date.now()));
  const capPct = user.daily_cap_micros > 0 ? Math.min(100, Math.round((todaySpend / user.daily_cap_micros) * 100)) : 0;
  const topupLine = lastTopup
    ? `آخر شحن ${fmtEgpRaw(lastTopup.amount_egp)} ج.م · ${escapeHtml(String(fmtDay(lastTopup.decided_at || lastTopup.created_at)).slice(5))}`
    : "مفيش شحن لسه";

  const hours = Array.isArray(hourly) ? hourly : [];
  const dayTotals = (() => {
    const map = new Map();
    for (const b of hours) {
      const cur = map.get(b.day) || { day: b.day, spend: 0, tokens: 0, count: 0 };
      cur.spend += Number(b.spend) || 0;
      cur.tokens += Number(b.tokens) || 0;
      cur.count += Number(b.count) || 0;
      map.set(b.day, cur);
    }
    return [...map.values()];
  })();
  const weekTotal = dayTotals.reduce((a, d) => a + d.spend, 0);
  const chartJson = JSON.stringify({ hourly: hours, rate }).replace(/</g, "\\u003c");

  const actRows = recent.length
    ? recent
        .map(
          (r) => `<div class="dact">
            <span class="dact-m"><span class="dact-dot${r.status < 400 ? "" : " bad"}"></span>${escapeHtml(r.model)}</span>
            <span class="dact-t">${fmtTokens((Number(r.prompt_tokens) || 0) + (Number(r.completion_tokens) || 0))} توكن</span>
            <span class="dact-c">${fmtEgpAuto(r.cost_micros)}</span>
            <span class="dact-w">${escapeHtml(fmtWhen(r.created_at).slice(5))}</span>
          </div>`
        )
        .join("")
    : `<p class="small muted center" style="margin:14px 0">مفيش طلبات لسه.</p>`;

  const body = `
  <style>
  .dash .dtiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:16px 0 18px}
  .dash .dtile{padding:13px 14px;border-radius:16px;border:1px solid var(--line);
    background:var(--panel);box-shadow:0 1px 2px rgba(16,24,40,.04);min-width:0}
  .dash .dtop{display:flex;align-items:center;gap:8px;margin-bottom:7px}
  .dash .dtile .di{width:28px;height:28px;flex:0 0 28px;border-radius:9px;display:grid;place-items:center;
    background:var(--accent-soft);color:var(--accent)}
  .dash .dtile .di svg{width:16px;height:16px}
  .dash .dtile .dl{font-size:12px;color:var(--muted);line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .dash .dtile .dv{font-size:19px;font-weight:800;letter-spacing:-.4px;line-height:1.3;white-space:nowrap}
  .dash .dtile .dh{font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.5}
  .dash .dbar{height:5px;border-radius:999px;background:rgba(77,107,254,.13);overflow:hidden;margin-top:7px}
  .dash .dbar i{display:block;height:100%;background:var(--accent);border-radius:999px}
  .dash .dcard{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px;margin-bottom:14px}
  .dash .dhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:10px}
  .dash .dhead h2{margin:0;font-size:17px}
  .dash .dsum{font-size:13px;color:var(--muted)}
  .dash .dchartwrap{position:relative;margin-top:4px}
  .dash .dchartwrap svg{width:100%;max-width:720px;margin-inline:auto;height:auto;display:block;direction:ltr;touch-action:pan-y}
  .dash .dtip{position:absolute;pointer-events:none;background:#0F1729;color:#fff;border-radius:10px;padding:7px 10px;
    font-size:12.5px;line-height:1.6;white-space:nowrap;transform:translate(-50%,-115%);opacity:0;transition:opacity .12s ease;
    box-shadow:0 10px 24px -12px rgba(15,23,41,.7);z-index:3;direction:rtl}
  .dash .dtip.on{opacity:1}
  .dash .dtip b{font-weight:800}
  .dash .ddaybox{margin-top:10px;border-top:1px solid var(--line);padding-top:10px;font-size:13.5px;line-height:1.8}
  .dash .ddaybox .dd-h{font-weight:800;font-size:13px;margin-inline-end:6px}
  .dash .dkeys{display:flex;align-items:center;gap:14px}
  .dash .dkeys .di{width:44px;height:44px;flex:0 0 44px;border-radius:13px;display:grid;place-items:center;
    background:var(--accent-soft);color:var(--accent)}
  .dash .dkeys .di svg{width:22px;height:22px}
  .dash .dkeys .dk1{font-size:15px;font-weight:800}
  .dash .dkeys .dk2{font-size:13.5px;color:var(--muted);margin-top:2px}
  .dash .dkeys .btn{margin-inline-start:auto}
  .dash .dact{display:grid;grid-template-columns:1.3fr .9fr .8fr .8fr;gap:8px;align-items:center;
    padding:10px 0;border-top:1px solid var(--line);font-size:13px}
  .dash .dact:first-of-type{border-top:0}
  .dash .dact-m{display:flex;align-items:center;gap:8px;font-weight:700;min-width:0}
  .dash .dact-m span.dact-dot{width:7px;height:7px;border-radius:50%;background:var(--ok);flex:0 0 7px}
  .dash .dact-m span.dact-dot.bad{background:var(--bad)}
  .dash .dact-t{color:var(--muted)}
  .dash .dact-c{font-weight:700;direction:ltr;unicode-bidi:isolate;text-align:start}
  .dash .dact-w{color:var(--muted);direction:ltr;unicode-bidi:isolate;text-align:end;font-size:12px}
  .dash .dtopbar{display:flex;align-items:center;gap:10px;margin:0 0 6px}
  .dash .dtopbar h1{margin:0;font-size:26px;line-height:1.2}
  .dash .dquick{display:flex;align-items:center;gap:8px;margin-inline-start:auto}
  .dash .dchip{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 13px;border-radius:999px;
    border:1px solid var(--line);background:var(--panel);color:var(--text);font-weight:800;font-size:13.5px;
    text-decoration:none;box-shadow:0 1px 2px rgba(16,24,40,.04);white-space:nowrap}
  .dash .dchip svg{width:18px;height:18px;color:var(--accent);flex:0 0 18px}
  .dash .dchip:hover{border-color:var(--accent-line);background:var(--accent-soft)}
  .dash .dbell{position:relative;width:38px;height:38px;flex:0 0 38px;border-radius:999px;border:1px solid var(--line);
    background:var(--panel);color:var(--muted);display:grid;place-items:center;text-decoration:none;
    box-shadow:0 1px 2px rgba(16,24,40,.04)}
  .dash .dbell svg{width:19px;height:19px}
  .dash .dbell:hover{color:var(--accent);border-color:var(--accent-line)}
  .dash .dbell.has{color:var(--accent);border-color:var(--accent-line);background:var(--accent-soft)}
  .dash .dbell i{position:absolute;top:-4px;inset-inline-end:-4px;min-width:18px;height:18px;border-radius:999px;
    background:#E5484D;color:#fff;font-style:normal;font-size:11.5px;font-weight:800;display:grid;place-items:center;
    padding:0 4px;border:2px solid var(--panel)}
  @media(max-width:900px){
    .dash .dtopbar h1{font-size:22px}
    .dash .dchip{height:34px;padding:0 11px;font-size:13.5px}
    .dash .dbell{width:34px;height:34px;flex-basis:34px}
    .dash .dbell svg{width:17px;height:17px}
    .dash .dtiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .dash .dtile{padding:12px;gap:10px}
    .dash .dtile .dv{font-size:17px}
    .dash .dact{grid-template-columns:1fr auto;row-gap:4px}
    .dash .dact-t{grid-column:1;font-size:12px}
    .dash .dact-w{grid-column:2;text-align:end}
  }
  </style>
  ${flash}
  <div class="dash">
  <div class="dtopbar"><h1>لوحتي</h1></div>
  ${newKey ? `<div class="flash ok">المفتاح الجديد ظاهر تحت مرة واحدة بس. انسخه دلوقتي — مش هنقدر نعرضه تاني.</div>` : ""}

  <div class="dtiles">
    <div class="dtile">
      <div class="dtop"><span class="di">${ICON_WALLET}</span><span class="dl">الرصيد الحالي</span></div>
      <div class="dv">${fmtEgpAuto(user.balance_micros)}</div>
        <div class="dh">${topupLine}</div>
    </div>
    <div class="dtile">
      <div class="dtop"><span class="di">${ICON_CHART}</span><span class="dl">تكلفة النهارده</span></div>
      <div class="dv">${fmtEgpAuto(todaySpend)}</div>
        ${user.daily_cap_micros > 0 ? `<div class="dbar"><i style="width:${capPct}%"></i></div><div class="dh">من حد ${fmtEgpAuto(user.daily_cap_micros)} يوميًا</div>` : `<div class="dh">إجمالي الاستهلاك ${fmtEgpAuto(totals.spend)}</div>`}
    </div>
    <div class="dtile">
      <div class="dtop"><span class="di">${ICON_BOLT}</span><span class="dl">Tokens الشهر ده</span></div>
      <div class="dv">${fmtTokens(monthTokens)}</div>
        <div class="dh">إجمالي ${fmtTokens(totals.tokens)} توكن</div>
    </div>
    <div class="dtile">
      <div class="dtop"><span class="di">${ICON_COIN}</span><span class="dl">طلبات آخر ٧ أيام</span></div>
      <div class="dv">${Number(weekRequests) || 0}</div>
        <div class="dh">إجمالي ${totals.count} طلب</div>
    </div>
  </div>

  ${newKey ? `<div class="dcard"><div class="dhead"><h2>مفتاحك الجديد</h2></div>
    <div class="keybox"><code>${escapeHtml(newKey)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(newKey)}">نسخ</button></div>
    <p class="small muted" style="margin-top:8px">ظاهر مرة واحدة بس — انسخه دلوقتي.</p></div>` : ""}

  ${hours.length ? `<div class="dcard dchart">
    <div class="dhead"><h2>الاستهلاك آخر ٧ أيام</h2><span class="dsum">${fmtEgpAuto(weekTotal)}</span></div>
    <div class="dchartwrap" id="dchart"></div>
    <div class="ddaybox" id="dday"><span class="muted small">مرّر على المنحنى أو المسه تشوف استهلاك كل ساعة — واضغط على يوم تشوف تفصيله.</span></div>
    <script type="application/json" id="dchartdata">${chartJson}</script>
  </div>` : ""}

  <div class="dcard dkeys">
    <div class="di">${ICON_KEY}</div>
    <div>
      <div class="dk1">مفاتيح الـ API</div>
      <div class="dk2">${activeKeys.length} شغال من ${keys.length} مفتاح</div>
    </div>
    <a class="btn btn-sm" href="/keys">إدارة المفاتيح</a>
  </div>

  <div class="dcard">
    <div class="dhead"><h2>الأنشطة</h2><a class="small" href="/usage">كل الاستخدام</a></div>
    ${actRows}
  </div>

  <script>
  (function () {
    var el = document.getElementById('dchart');
    var raw = document.getElementById('dchartdata');
    if (!el || !raw) return;
    var D = {};
    try { D = JSON.parse(raw.textContent || '{}'); } catch (e) { return; }
    var H = D.hourly || [];
    if (!H.length) return;
    var RATE = Number(D.rate) || 60;
    var W = 720, HH = 210, padX = 16, padT = 26, padB = 30;
    var max = 1, i;
    for (i = 0; i < H.length; i++) if (Number(H[i].spend) > max) max = Number(H[i].spend);
    var step = (W - padX * 2) / Math.max(1, H.length - 1);
    function X(k) { return padX + k * step; }
    function Y(v) { return padT + (1 - v / max) * (HH - padT - padB); }
    function egp(micros) {
      var v = (Number(micros) || 0) / 1000000 * RATE;
      var d = v >= 100 ? 0 : v >= 1 ? 2 : 4;
      return v.toFixed(d) + ' ج.م';
    }
    function tok(n) {
      n = Number(n) || 0;
      if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
      if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
      return String(n);
    }
    var line = '', k;
    for (k = 0; k < H.length; k++) line += (k ? ' L ' : 'M ') + X(k).toFixed(1) + ' ' + Y(Number(H[k].spend) || 0).toFixed(1);
    var base = (HH - padB).toFixed(1);
    var area = line + ' L ' + X(H.length - 1).toFixed(1) + ' ' + base + ' L ' + X(0).toFixed(1) + ' ' + base + ' Z';
    var grid = '';
    [0, 0.5, 1].forEach(function (f) {
      var gy = (padT + (1 - f) * (HH - padT - padB)).toFixed(1);
      grid += '<line x1="' + padX + '" y1="' + gy + '" x2="' + (W - padX) + '" y2="' + gy + '" stroke="rgba(27,35,52,.08)" stroke-width="1" stroke-dasharray="4 6"/>';
    });
    var xlab = '';
    for (var d = 0; d < 7; d++) {
      var idx = d * 24 + 12;
      if (idx > H.length - 1) idx = H.length - 1;
      var lab = String(H[idx].day || '').slice(5).replace('-', '/');
      xlab += '<text x="' + X(idx).toFixed(1) + '" y="' + (HH - 8) + '" text-anchor="middle" font-size="11" fill="rgba(27,35,52,.5)" font-family="inherit">' + lab + '</text>';
    }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + HH + '" role="img" aria-label="الاستهلاك آخر ٧ أيام">'
      + '<defs><linearGradient id="dashFill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28"/><stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/></linearGradient></defs>'
      + grid
      + '<rect id="dband" x="0" y="' + padT + '" width="0" height="' + (HH - padT - padB) + '" fill="var(--accent)" opacity="0.07" rx="4"/>'
      + '<path d="' + area + '" fill="url(#dashFill2)"/>'
      + '<path d="' + line + '" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>'
      + '<line id="dhline" x1="0" y1="' + padT + '" x2="0" y2="' + base + '" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 4" opacity="0"/>'
      + '<circle id="dhdot" r="4" fill="#ffffff" stroke="var(--accent)" stroke-width="2.4" opacity="0"/>'
      + xlab + '</svg><div class="dtip" id="dtip"></div>';
    el.innerHTML = svg;
    var svgEl = el.querySelector('svg'), tip = el.querySelector('.dtip'),
        hline = el.querySelector('#dhline'), dot = el.querySelector('#dhdot'), band = el.querySelector('#dband');

    function idxFrom(clientX) {
      var r = svgEl.getBoundingClientRect();
      var nx = (clientX - r.left) / r.width * W;
      var k2 = Math.round((nx - padX) / step);
      if (k2 < 0) k2 = 0;
      if (k2 > H.length - 1) k2 = H.length - 1;
      return k2;
    }
    function show(k2) {
      var b = H[k2];
      var px = X(k2), py = Y(Number(b.spend) || 0);
      hline.setAttribute('x1', px); hline.setAttribute('x2', px); hline.setAttribute('opacity', '0.55');
      dot.setAttribute('cx', px); dot.setAttribute('cy', py); dot.setAttribute('opacity', '1');
      var hh = String(b.hour).padStart(2, '0') + ':00';
      tip.innerHTML = '<b>' + String(b.day).slice(5).replace('-', '/') + ' · ' + hh + '</b><br>' + egp(b.spend) + ' · ' + tok(b.tokens) + ' توكن · ' + (Number(b.count) || 0) + ' طلب';
      tip.style.left = (px / W * 100) + '%';
      tip.style.top = (py / HH * 100) + '%';
      tip.classList.add('on');
    }
    function hide() {
      tip.classList.remove('on');
      hline.setAttribute('opacity', '0');
      dot.setAttribute('opacity', '0');
    }
    function dayDetail(k2) {
      var day = H[k2].day, spend = 0, tokens = 0, count = 0, best = null;
      for (var j = 0; j < H.length; j++) {
        if (H[j].day !== day) continue;
        spend += Number(H[j].spend) || 0;
        tokens += Number(H[j].tokens) || 0;
        count += Number(H[j].count) || 0;
        if (!best || Number(H[j].spend) > Number(best.spend)) best = H[j];
      }
      var box = document.getElementById('dday');
      if (box) {
        box.innerHTML = '<span class="dd-h">' + String(day).slice(5).replace('-', '/') + '</span>'
          + egp(spend) + ' · ' + tok(tokens) + ' توكن · ' + count + ' طلب'
          + (best && Number(best.spend) > 0 ? ' · أعلى ساعة ' + String(best.hour).padStart(2, '0') + ':00 بـ ' + egp(best.spend) : ' · مفيش استهلاك في اليوم ده');
      }
      var dayIndex = Math.floor(k2 / 24);
      band.setAttribute('x', X(dayIndex * 24).toFixed(1));
      band.setAttribute('width', Math.max(step * 24, 2).toFixed(1));
    }
    svgEl.addEventListener('mousemove', function (e) { show(idxFrom(e.clientX)); });
    svgEl.addEventListener('mouseleave', hide);
    svgEl.addEventListener('touchstart', function (e) { if (e.touches[0]) show(idxFrom(e.touches[0].clientX)); }, { passive: true });
    svgEl.addEventListener('touchmove', function (e) { if (e.touches[0]) show(idxFrom(e.touches[0].clientX)); }, { passive: true });
    svgEl.addEventListener('touchend', function () { setTimeout(hide, 1800); });
    svgEl.addEventListener('click', function (e) { dayDetail(idxFrom(e.clientX)); });
  })();
  </script>

  ${user.role === "admin" ? `<div class="dcard dkeys">
    <div class="di">${ICON_CHART}</div>
    <div><div class="dk1">لوحة التحكم</div><div class="dk2">الأرصدة والمستخدمين وطلبات الشحن</div></div>
    <a class="btn btn-sm" href="/admin">افتح لوحة التحكم</a>
  </div>` : ""}
  </div>`;
  return shell({ title: "لوحتي", user, active: "dashboard", body, brand: true });
}

export function usagePage({ user, totals, todaySpend, recent, byModel, flash = "", page = 1, totalPages = 1, totalRequests = 0, pageSize = 50 }) {
  const rows = recent.length
    ? recent
        .map(
          (r) => `<tr>
          <td class="mono small">${escapeHtml(fmtWhenSeconds(r.created_at))}</td>
          <td><span class="badge">${escapeHtml(r.model)}</span></td>
          <td class="num">${r.prompt_tokens}</td>
          <td class="num">${r.completion_tokens}</td>
          <td class="num">${fmtEgpAuto(r.cost_micros)}</td>
          <td class="num">${r.latency_ms}ms</td>
          <td>${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted center">مفيش طلبات لسه.</td></tr>`;
  const modelRows = byModel.length
    ? byModel
        .map(
          (m) => `<tr><td><span class="badge">${escapeHtml(m.model)}</span></td><td class="num">${m.count}</td><td class="num">${m.tokens}</td><td class="num">${fmtEgpAuto(m.spend)}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted center">—</td></tr>`;

  const body = `
  ${flash}
  <h1>الاستخدام</h1>
  <div class="stats4">
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.count}</div></div>
    <div class="card stat"><div class="label">إجمالي التوكنز</div><div class="value">${fmtTokens(totals.tokens)}</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(totals.spend)}</div></div>
    <div class="card stat"><div class="label">استهلاك النهاردة</div><div class="value">${fmtEgpAuto(todaySpend)}</div>
      ${user.daily_cap_micros > 0 ? `<div class="hint">الحد اليومي ${fmtEgpAuto(user.daily_cap_micros)}</div>` : ""}</div>
  </div>
  <div class="card" style="margin-top:18px">
    <h2>حسب الموديل</h2>
    <table><thead><tr><th>الموديل</th><th class="num">طلبات</th><th class="num">توكنز</th><th class="num">التكلفة</th></tr></thead><tbody>${modelRows}</tbody></table>
  </div>
  <div class="card">
    <div class="sec-title"><h2>كل الطلبات</h2><span class="small muted">${totalRequests} طلب · كل الأوقات بتوقيت القاهرة</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>الموديل</th><th class="num">داخلة</th><th class="num">خارجة</th><th class="num">التكلفة</th><th class="num">الزمن</th><th>الحالة</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    ${totalPages > 1 ? `<div class="pager">
      <a class="btn btn-sm" href="/usage?p=${page - 1}"${page <= 1 ? ' aria-disabled="true"' : ""}>السابق</a>
      <span class="pinfo">صفحة ${page} من ${totalPages} · ${totalRequests} طلب</span>
      <a class="btn btn-sm" href="/usage?p=${page + 1}"${page >= totalPages ? ' aria-disabled="true"' : ""}>التالي</a>
    </div>` : ""}
  </div>`;
  return shell({ title: "الاستخدام", user, active: "usage", body });
}

const COPY_CSS = `<style>
.copyfield{margin:8px 0}
.cflabel{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}
.cfrow{display:flex;gap:8px;align-items:stretch}
.cfinput{flex:1 1 auto;min-width:0;height:42px;padding:0 12px;border:1px solid var(--line2);border-radius:10px;
  background:var(--bg2);color:var(--text);font-size:13.5px;direction:ltr;text-align:left;
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.cfshow{margin-top:6px;font-size:12.5px;color:var(--muted);direction:ltr;text-align:left;
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all;line-height:1.6}
.cfinput:focus{outline:none;border-color:var(--accent)}
.cfbtn{white-space:nowrap;min-width:74px;font-weight:700}
.fmtblock{border-top:1px solid var(--line);padding-top:14px;margin-top:16px}
.fmtblock:first-of-type{border-top:0;padding-top:0;margin-top:6px}
.fmtblock h3{margin:0 0 4px;font-size:16px}
</style>`;

/** حقل عنوان قابل للتحديد والنسخ بزرار واحد. */
export function copyField(value, label = "") {
  const v = escapeHtml(String(value));
  return `<div class="copyfield">
    ${label ? `<span class="cflabel">${escapeHtml(label)}</span>` : ""}
    <div class="cfrow">
      <input class="cfinput" dir="ltr" readonly value="${v}" aria-label="${escapeHtml(label || "العنوان")}" onclick="this.select()">
      <button class="btn btn-sm copy cfbtn" type="button" data-copy="${v}">نسخ</button>
    </div>
    <div class="cfshow" dir="ltr">${v}</div>
  </div>`;
}

export function docsPage({ user, models, baseUrl }) {
  const money = (v) => (Number.isFinite(v) ? v.toFixed(2) + " ج.م" : '<span class="badge warn">غير محدد</span>');
  const modelRows = models
    .map((m) => {
      // الموديل المجاني في فترة الإطلاق: بنقول إنه مجاني، والسعر المكتوب هو سعر ما بعد الإطلاق.
      if (m.freeNow) {
        return `<tr>
        <td class="mono">${escapeHtml(m.name)}</td>
        <td>${escapeHtml(m.label)} <span class="badge ok">مجاني</span></td>
        <td class="small muted">${escapeHtml(m.description || "")}</td>
        <td class="num" colspan="2"><b>مجاني دلوقتي</b>${m.freeLabel ? ` <span class="small muted">(لحد ${escapeHtml(m.freeLabel)})</span>` : ""}
          <div class="small muted">بعد الإطلاق: ${money(m.price_in_egp)} إدخال / ${money(m.price_out_egp)} إخراج لكل مليون توكن</div></td>
      </tr>`;
      }
      return `<tr>
        <td class="mono">${escapeHtml(m.name)}</td>
        <td>${escapeHtml(m.label)}</td>
        <td class="small muted">${escapeHtml(m.description || "")}</td>
        <td class="num">${money(m.price_in_egp)}</td>
        <td class="num">${money(m.price_out_egp)}</td>
      </tr>`;
    })
    .join("");

  const curl = `curl ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${models[0]?.name || "suly-onyx"}",
    "messages": [
      {"role": "user", "content": "اكتب جملة ترحيب قصيرة"}
    ]
  }'`;

  const py = `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}/v1",
    api_key="sk-suly-YOUR_KEY",
)

resp = client.chat.completions.create(
    model="${models[0]?.name || "suly-onyx"}",
    messages=[{"role": "user", "content": "اكتب جملة ترحيب قصيرة"}],
)
print(resp.choices[0].message.content)`;

  const js = `const res = await fetch("${baseUrl}/v1/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": "Bearer sk-suly-YOUR_KEY",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "${models[0]?.name || "suly-onyx"}",
    messages: [{ role: "user", content: "اكتب جملة ترحيب قصيرة" }],
  }),
});
const data = await res.json();
console.log(data.choices[0].message.content);`;

  const cursorCfg = `// Cursor → Settings → Models → OpenAI API
Base URL: ${baseUrl}/v1
API Key:  sk-suly-YOUR_KEY
Model:    ${models[0]?.name || "suly-onyx"}`;

  const vscodeCfg = `// VS Code + Continue
models:
  - name: ${models[0]?.name || "suly-onyx"}
    provider: openai
    apiBase: ${baseUrl}/v1
    apiKey: sk-suly-YOUR_KEY
    model: ${models[0]?.name || "suly-onyx"}`;

  const clineCfg = `// Cline → Settings → API Provider: OpenAI Compatible
Base URL: ${baseUrl}/v1
API Key:  sk-suly-YOUR_KEY
Model ID: ${models[0]?.name || "suly-onyx"}`;

  const body = `
  ${COPY_CSS}
  <h1>التوثيق</h1>
  <p class="lead" style="font-size:17px;color:#4A5468">البوابة بتتكلم نفس صيغة OpenAI، فبتشتغل مع أي مكتبة أو أداة بتدعم <span class="mono">base_url</span> مخصص.</p>

  <div class="grid c2" style="margin-top:18px">
    <div class="card"><h2>العنوان الأساسي — OpenAI</h2>${copyField(`${baseUrl}/v1`, "Base URL")}<p class="small muted" style="margin-top:10px">مسار الشات: <span class="mono">/v1/chat/completions</span> — مسار الموديلات: <span class="mono">/v1/models</span></p></div>
    <div class="card"><h2>المصادقة</h2>${codeBlock('Authorization: Bearer sk-suly-YOUR_KEY')}<p class="small muted" style="margin-top:10px">${user ? 'المفتاح بتاعك موجود في <a href="/dashboard">لوحتك</a>.' : 'المفتاح بيتولد لحسابك بعد التسجيل.'}</p></div>
  </div>

  <div class="card" id="formats">
    <div class="sec-title"><h2>تلات صيغ — نفس الموديلات ونفس الرصيد</h2><span class="muted small">اختار الصيغة اللي أداتك بتتكلمها</span></div>
    <p class="small muted" style="margin-bottom:6px">كل المسارات بتحوّل داخليًا لنفس الموديلات ونفس الحساب: الخصم من الرصيد والحد اليومي بيتحسبوا بنفس الطريقة على التلاتة. اسم الموديل هو نفسه في كل المسارات (زي <span class="mono">suly-onyx-3.0</span>).</p>

    <div class="fmtblock">
      <h3>١. OpenAI — الأساسي</h3>
      ${copyField(`${baseUrl}/v1`, "Base URL (OpenAI SDK / أي أداة متوافقة)")}
      <p class="small muted">المسار: <span class="mono">POST /v1/chat/completions</span> — المصادقة: <span class="mono">Authorization: Bearer sk-suly-...</span> — بيدعم <span class="mono">stream:true</span>.</p>
      ${codeBlock(`curl ${baseUrl}/v1/chat/completions \
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"${models[0]?.name || "suly-onyx-5"}","messages":[{"role":"user","content":"اكتب سطر عن القاهرة"}]}'`)}
    </div>

    <div class="fmtblock">
      <h3>٢. Anthropic — /v1/messages</h3>
      ${copyField(baseUrl, "Base URL (Anthropic SDK: ANTHROPIC_BASE_URL)")}
      <p class="small muted">المسار: <span class="mono">POST /v1/messages</span> — المصادقة: <span class="mono">x-api-key: sk-suly-...</span> (أو <span class="mono">Authorization: Bearer</span>) — بيقبل <span class="mono">system</span> و<span class="mono">max_tokens</span> و<span class="mono">stop_sequences</span>، والرد بيرجع بصيغة Anthropic (<span class="mono">content[].text</span> و<span class="mono">usage.input_tokens</span>). الستريمنج مدعوم: زوّد <span class="mono">stream:true</span>.</p>
      ${codeBlock(`curl ${baseUrl}/v1/messages \
  -H "x-api-key: sk-suly-YOUR_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{"model":"${models[0]?.name || "suly-onyx-5"}","max_tokens":256,"messages":[{"role":"user","content":"اكتب سطر عن القاهرة"}]}'`)}
      <p class="small muted">ستريمنج: زوّد <span class="mono">"stream":true</span> في الجسم.</p>
    </div>

    <div class="fmtblock">
      <h3>٣. Gemini — generateContent</h3>
      ${copyField(baseUrl, "Base URL (Gemini SDK: httpOptions.base_url)")}
      <p class="small muted">المسار: <span class="mono">POST /v1beta/models/{model}:generateContent</span> — المصادقة: <span class="mono">x-goog-api-key: sk-suly-...</span> أو <span class="mono">?key=</span> — بيقبل <span class="mono">contents[].parts[].text</span> و<span class="mono">systemInstruction</span> و<span class="mono">generationConfig</span>، والرد بيرجع بصيغة Gemini (<span class="mono">candidates[].content.parts[].text</span> و<span class="mono">usageMetadata</span>). الستريمنج عبر <span class="mono">:streamGenerateContent?alt=sse</span> مدعوم.</p>
      ${codeBlock(`curl "${baseUrl}/v1beta/models/${models[0]?.name || "suly-onyx-5"}:generateContent" \
  -H "x-goog-api-key: sk-suly-YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"اكتب سطر عن القاهرة"}]}]}'`)}
      <p class="small muted">ستريمنج: <span class="mono">POST /v1beta/models/{model}:streamGenerateContent?alt=sse</span> بنفس الجسم.</p>
    </div>

    <div class="fmtblock">
      <h3>الصور والصوت على مساري Anthropic وGemini</h3>
      <ul class="small muted" style="margin:0;padding-inline-start:18px;line-height:1.9">
        <li><b>الصور مدعومة على المسارين.</b> على Anthropic ابعت بلوك <span class="mono">image</span> بـ <span class="mono">source.type=base64</span> (أو <span class="mono">url</span>)، وعلى Gemini استخدم <span class="mono">inlineData</span> أو <span class="mono">fileData</span> جوه <span class="mono">parts</span>. بنحوّلها لصيغة المزوّد، والموديل لازم يكون بيفهم صور (زي <span class="mono">suly-onyx-3.0</span>).</li>
        <li><b>الصوت:</b> التحويل مدعوم (<span class="mono">input_audio</span>)، بس لازم الموديل نفسه يقبل إدخال صوت. الموديلات الحالية نص وصور، فمش بيرجع غير خطأ من المزوّد لو بعتّ صوت.</li>
        <li>لسه مش مدعوم: الفيديو وملفات PDF على المسارين، والصور في الردود الستريمنج.</li>
      </ul>
      ${codeBlock(`curl ${baseUrl}/v1/messages \
  -H "x-api-key: sk-suly-YOUR_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{"model":"${models[0]?.name || "suly-onyx-5"}","max_tokens":256,"messages":[{"role":"user","content":[{"type":"text","text":"وصف الصورة"},{"type":"image","source":{"type":"base64","media_type":"image/png","data":"<base64>"}}]}]}'`)}
      ${codeBlock(`curl "${baseUrl}/v1beta/models/${models[0]?.name || "suly-onyx-5"}:generateContent" \
  -H "x-goog-api-key: sk-suly-YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"وصف الصورة"},{"inlineData":{"mimeType":"image/png","data":"<base64>"}}]}]}'`)}
      <p class="small muted" style="margin-top:10px"><b>الستريمنج مدعوم على التلات مسارات:</b> OpenAI بـ <span class="mono">stream:true</span>، وAnthropic بـ <span class="mono">stream:true</span> (أحداث <span class="mono">message_start</span> / <span class="mono">content_block_delta</span> / <span class="mono">message_delta</span> / <span class="mono">message_stop</span>)، وGemini بـ <span class="mono">:streamGenerateContent?alt=sse</span>. الأدوات (tools / tool_use / functionCall) مدعومة على التلاتة كمان.</p>
    </div>
  </div>

  <div class="card">
    <h2>الموديلات وأسماؤها عندنا</h2>
    <table class="tbl-models"><thead><tr><th>الاسم</th><th>الموديل</th><th>الوصف</th><th class="num">داخلة / مليون توكن</th><th class="num">خارجة / مليون توكن</th></tr></thead><tbody>${modelRows}</tbody></table>
    <p class="small muted" style="margin-top:10px">الأسعار بالجنيه المصري لكل مليون توكن. التكلفة بتتخصم من الرصيد بعد كل طلب.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>أمثلة كود</h2><span class="muted small">كلها بتضرب على ${escapeHtml(baseUrl)}/v1</span></div>
    <div class="tabs" id="doctabs">
      <button class="on" data-tab="curl" type="button">cURL</button>
      <button data-tab="py" type="button">Python SDK</button>
      <button data-tab="js" type="button">JavaScript SDK</button>
      <button data-tab="cursor" type="button">Cursor</button>
      <button data-tab="vscode" type="button">VS Code</button>
      <button data-tab="cline" type="button">Cline</button>
    </div>
    <div data-panel="curl">${codeBlock(curl)}</div>
    <div data-panel="py" style="display:none">${codeBlock(py)}</div>
    <div data-panel="js" style="display:none">${codeBlock(js)}</div>
    <div data-panel="cursor" style="display:none">${codeBlock(cursorCfg)}</div>
    <div data-panel="vscode" style="display:none">${codeBlock(vscodeCfg)}</div>
    <div data-panel="cline" style="display:none">${codeBlock(clineCfg)}</div>
    <script>
      (function(){
        var box=document.getElementById("doctabs");
        if(!box) return;
        box.addEventListener("click",function(e){
          var b=e.target.closest("button[data-tab]"); if(!b) return;
          box.querySelectorAll("button").forEach(function(x){x.classList.remove("on")});
          b.classList.add("on");
          document.querySelectorAll("[data-panel]").forEach(function(p){
            p.style.display = p.getAttribute("data-panel")===b.getAttribute("data-tab") ? "" : "none";
          });
        });
      })();
    </script>
  </div>

  <div class="card">
    <h2>الرد</h2>
    <p class="small muted" style="margin:0 0 10px">المخرجات دي ناتجة عن نماذج لغوية، وقابلة للخطأ. راجعها بنفسك قبل ما تعتمد عليها.</p>
    ${codeBlock(`{
  "id": "chatcmpl-...",
  "object": "chat.completion",
  "model": "${models[0]?.name || "suly-onyx"}",
  "choices": [
    {"index": 0, "message": {"role": "assistant", "content": "..."}, "finish_reason": "stop"}
  ],
  "usage": {"prompt_tokens": 12, "completion_tokens": 40, "total_tokens": 52}
}`)}
  </div>

  <div class="card">
    <h2>الأخطاء</h2>
    <table><thead><tr><th class="num">الكود</th><th>الكود الداخلي</th><th>المعنى</th><th>الحل</th></tr></thead><tbody>
      ${ERRORS.map((e) => `<tr><td class="num">${escapeHtml(e.status)}</td><td class="mono small">${escapeHtml(e.code)}</td><td>${escapeHtml(e.meaning)}</td><td>${escapeHtml(e.fix)}</td></tr>`).join("")}
    </tbody></table>
    <p class="small muted" style="margin-top:10px">الأخطاء بترجع بنفس شكل OpenAI: <span class="mono">{"error": {"message": "...", "type": "...", "code": "..."}}</span></p>
  </div>`;
  return shell({ title: "التوثيق", user, active: "docs", body, path: "/docs" });
}

export function adminPage({ admin, users, invites, totals, flash = "", newInvite = null, open = false, topups = [], topupHistory = [] }) {
  const userRows = users.length
    ? users
        .map(
          (u) => `<tr>
          <td><div>${escapeHtml(u.name || "—")} ${u.role === "admin" ? '<span class="badge warn">أدمن</span>' : ""}</div><div class="small muted mono">${escapeHtml(u.email)}</div></td>
          <td>${u.status === "active" ? '<span class="badge ok">شغال</span>' : '<span class="badge bad">موقوف</span>'}</td>
          <td class="num">${fmtEgpAuto(u.balance_micros)}</td>
          <td class="num">${fmtEgpAuto(u.today_spend || 0)}</td>
          <td class="num">${u.daily_cap_micros > 0 ? fmtEgpAuto(u.daily_cap_micros) : "—"}</td>
          <td class="num">${u.request_count || 0} · ${fmtEgpAuto(u.total_spend || 0)}</td>
          <td>
            <div class="actions">
              <form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/balance">
                <input name="amount" placeholder="10" dir="ltr" required>
                <button class="btn-ok" type="submit">إضافة</button>
              </form>
              <form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/cap">
                <input name="cap" placeholder="0" dir="ltr">
                <button type="submit">حد</button>
              </form>
              ${u.role === "admin" ? "" : `<form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/status">
                <input type="hidden" name="status" value="${u.status === "active" ? "disabled" : "active"}">
                <button class="${u.status === "active" ? "btn-danger" : "btn-ok"}" type="submit">${u.status === "active" ? "إيقاف" : "تشغيل"}</button>
              </form>`}
            </div>
          </td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted center">مفيش مستخدمين.</td></tr>`;

  const inviteRows = invites.length
    ? invites
        .map(
          (i) => `<tr>
          <td class="mono">${escapeHtml(i.code)}</td>
          <td class="small muted">${escapeHtml(i.note || "—")}</td>
          <td class="num">${i.used_count}/${i.max_uses}</td>
          <td>${i.revoked ? '<span class="badge bad">ملغي</span>' : i.used_count >= i.max_uses ? '<span class="badge warn">مستخدم</span>' : '<span class="badge ok">متاح</span>'}</td>
          <td class="mono small">${escapeHtml(fmtDay(i.created_at))}</td>
          <td>${i.revoked ? "" : `<form method="post" action="/admin/invites/${escapeHtml(i.code)}/revoke"><button class="btn btn-sm btn-danger" type="submit">إلغاء</button></form>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش أكواد دعوة. اعمل واحد عشان تقدر تسجّل مستخدمين.</td></tr>`;

  const topupRows = topups.length
    ? topups
        .map(
          (t) => `<tr>
          <td><div class="small mono">${escapeHtml(t.email || "")}</div></td>
          <td class="num">${fmtEgpRaw(t.amount_egp)} ج.م</td>
          <td class="small hide-sm" style="white-space:nowrap">${whenText(t.created_at)}</td>
          <td><div class="actions">
            <form method="post" action="/admin/topups/${escapeHtml(t.id)}/approve"><button class="btn btn-sm btn-ok" type="submit">موافقة</button></form>
            <form method="post" action="/admin/topups/${escapeHtml(t.id)}/reject"><button class="btn btn-sm btn-danger" type="submit">رفض</button></form>
          </div></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted center">مفيش طلبات شحن معلقة.</td></tr>`;

  const topupHistoryRows = topupHistory
    .map(
      (t) => `<tr>
      <td class="small mono">${escapeHtml(t.email || "")}</td>
      <td class="num">${fmtEgpRaw(t.amount_egp)} ج.م</td>
      <td>${
        t.status === "approved"
          ? '<span class="badge ok">اتوافق</span>'
          : t.status === "rejected"
          ? '<span class="badge bad">مرفوض</span>'
          : '<span class="badge">ملغي</span>'
      }</td>
      <td class="small hide-sm" style="white-space:nowrap">${whenText(t.decided_at)}</td>
    </tr>`
    )
    .join("");

  const body = `
  ${flash}
  ${newInvite ? `<div class="flash ok">كود دعوة جديد: <span class="mono" style="font-size:16px">${escapeHtml(newInvite)}</span></div>` : ""}
  <div class="sec-title"><h1 style="margin:0">لوحة الأدمن</h1><span class="muted small">${escapeHtml(admin.email)}</span></div>
  <div class="card" style="margin-bottom:18px">
    <div class="sec-title"><h2>التسجيل</h2><span class="badge ${open ? "ok" : ""}">${open ? "مفتوح للكل" : "بكود دعوة بس"}</span></div>
    <p class="small muted">${open ? "أي حد يقدر يعمل حساب من غير كود." : "كل مستخدم عنده كود دعوة شخصي بيقدر يشاركه."}</p>
    <form method="post" action="/admin/signup-mode">
      <input type="hidden" name="open" value="${open ? "0" : "1"}">
      <button class="btn ${open ? "" : "btn-primary"}" type="submit">${open ? "رجّعه بكود دعوة بس" : "افتح التسجيل للكل"}</button>
    </form>
  </div>
  <div class="grid c4">
    <div class="card stat"><div class="label">المستخدمين</div><div class="value">${totals.users}</div></div>
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.requests}</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(totals.spend)}</div></div>
    <div class="card stat"><div class="label">إجمالي الأرصدة</div><div class="value">${fmtEgpAuto(totals.balances)}</div><div class="hint">المتبقي عند المستخدمين</div></div>
  </div>

  <div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>المستخدمون</h2><span class="small muted">الرصيد بالجنيه المصري — الحد اليومي ٠ = بدون حد</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>المستخدم</th><th>الحالة</th><th class="num">الرصيد</th><th class="num">النهارده</th><th class="num">الحد اليومي</th><th class="num">طلبات · إجمالي</th><th></th></tr></thead>
      <tbody>${userRows}</tbody>
    </table></div>
  </div>

  <div class="card">
    <div class="sec-title"><h2>أكواد الدعوة (اختياري — مقفول افتراضيًا)</h2></div>
    <form method="post" action="/admin/invites" class="row" style="margin-bottom:14px">
      <input name="note" placeholder="ملاحظة (اختياري)">
      <input name="max_uses" placeholder="عدد الاستخدامات" value="1" dir="ltr" style="text-align:left;max-width:160px">
      <button class="btn btn-primary" type="submit">توليد كود</button>
    </form>
    <table><thead><tr><th>الكود</th><th>ملاحظة</th><th class="num">الاستخدام</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${inviteRows}</tbody></table>
  </div>`;
  return shell({ title: "لوحة الأدمن", user: admin, active: "admin", body });
}

export function errorPage({ title, message, user = null }) {
  const body = `<div class="card center" style="max-width:560px;margin:40px auto"><h1>${escapeHtml(title)}</h1><p class="muted">${escapeHtml(message)}</p><a class="btn btn-primary" href="/">الرئيسية</a></div>`;
  return shell({ title, user, body });
}

export function keysPage({ user, keys = [], newKey = null, flash = "", baseUrl = "" }) {
  const activeKeys = keys.filter((k) => k.status === "active");
  // المفتاح بيتعرض sk-suly- + أول حرفين + قناع + آخر ٣. الكامل بيظهر مرة واحدة وقت الإنشاء.
  const masked = (k) => maskKey(k);
  const egpOf = (micros) => ((Number(micros) || 0) / 1e6 * egpRate()).toFixed(2);

  const KEY_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3"/><path d="M17 6l2.5 2.5"/><path d="M14.5 8.5 17 11"/></svg>`;
  const PENCIL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;
  const PAUSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5v14"/><path d="M15 5v14"/></svg>`;
  const PLAY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4.5 19 12 7 19.5z"/></svg>`;
  const TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;

  const rows = keys.length
    ? keys
        .map((k) => {
          const active = k.status === "active";
          const spend = Number(k.spend_micros || 0);
          const cap = Number(k.cap_micros || 0);
          const requests = Number(k.request_count || 0);
          const pct = cap > 0 ? Math.min(100, Math.round((spend / cap) * 100)) : 0;
          const expired = k.expires_at ? Date.parse(k.expires_at) <= Date.now() : false;
          const paused = k.status === "paused";
          const badge = paused
            ? `<span class="badge warn">موقوف مؤقتًا</span>`
            : !active
            ? `<span class="badge bad">متوقف</span>`
            : expired
              ? `<span class="badge bad">منتهي</span>`
              : `<span class="badge ok">نشط</span>`;
          return `<div class="kcard">
            <div class="kico">${KEY_ICON}</div>
            <div class="kbody">
              <div class="khead"><span class="kname">${escapeHtml(k.label || "مفتاح")}</span>${badge}</div>
              <div class="kmask mono">${escapeHtml(masked(k))}</div>
              <div class="kstats">
                <div><span>الانتهاء</span><b>${k.expires_at ? escapeHtml(fmtDay(k.expires_at)) : "—"}</b></div>
                <div><span>الطلبات</span><b class="mono">${requests}</b></div>
                <div><span>الاستهلاك / السقف</span><b class="mono">${fmtEgpAuto(spend)}${cap > 0 ? " / " + fmtEgpAuto(cap) : " / بدون سقف"}</b></div>
              </div>
              <div class="kbar${cap > 0 ? "" : " none"}"><i style="width:${cap > 0 ? Math.max(pct, 2) : 0}%"></i></div>
            </div>
            <div class="kacts">
              ${
                active
                  ? `<button class="kbtn" type="button" data-edit="${escapeHtml(k.id)}" data-cap="${cap > 0 ? egpOf(cap) : ""}" data-exp="${k.expires_at ? escapeHtml(String(k.expires_at).slice(0, 10)) : ""}">${PENCIL}<span>تعديل</span></button>
              <form method="post" action="/keys/pause" data-confirm="إيقاف المفتاح مؤقتًا؟ الطلبات اللي بتستخدمه هتترفض لحد ما ترجّعه، والمفتاح نفسه وسجله بيفضلوا زي ما هما." data-confirm-title="إيقاف مؤقت" data-confirm-label="إيقاف مؤقت"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="kbtn" type="submit">${PAUSE}<span>إيقاف مؤقت</span></button></form>
              <form method="post" action="/keys/delete" data-confirm="تأكيد حذف المفتاح ده؟ الطلبات اللي استخدمته هتفضل في السجل." data-confirm-title="حذف المفتاح" data-confirm-label="حذف"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="kbtn danger" type="submit">${TRASH}<span>حذف</span></button></form>`
                  : paused
                    ? `<form method="post" action="/keys/resume"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="kbtn" type="submit">${PLAY}<span>تشغيل</span></button></form>
              <form method="post" action="/keys/delete" data-confirm="حذف المفتاح من القائمة؟" data-confirm-title="حذف المفتاح" data-confirm-label="حذف"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="kbtn danger" type="submit">${TRASH}<span>حذف</span></button></form>`
                    : `<form method="post" action="/keys/delete" data-confirm="حذف المفتاح من القائمة؟" data-confirm-title="حذف المفتاح" data-confirm-label="حذف"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="kbtn danger" type="submit">${TRASH}<span>حذف</span></button></form>`
              }
            </div>
          </div>`;
        })
        .join("")
    : `<div class="card center"><p class="small muted" style="margin:12px 0">مفيش مفاتيح لسه. اضغط «إنشاء مفتاح» وتاخد مفتاحك الأول.</p></div>`;

  const validityOptions = (withKeep) => `
    ${withKeep ? `<option value="keep">إلغاء كما هو</option><option value="clear">إزالة الانتهاء</option>` : `<option value="never">بدون انتهاء</option>`}
    <option value="7">تخصيص 7 أيام</option>
    <option value="30">30 يوم</option>
    <option value="90">90 يوم</option>
    <option value="180">6 أشهر</option>
    <option value="365">سنة واحدة</option>
    <option value="custom">تاريخ مخصص</option>`;

  const body = `
  ${COPY_CSS}
  ${flash}
  <style>
  .keys .khead2{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px}
  .keys .khead2 h1{margin:0;font-size:26px}
  .keys .ksub{color:var(--muted);font-size:13px;margin:0 0 16px}
  .keys .kactsbar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}
  .keys .kactsbar .btn{height:42px;padding:0 18px;display:inline-flex;align-items:center;gap:7px;font-weight:700}
  .keys .kcard{display:flex;gap:14px;align-items:flex-start;background:var(--panel);border:1px solid var(--line);
    border-radius:14px;padding:15px 16px;margin-bottom:11px;flex-wrap:wrap}
  .keys .kico{width:40px;height:40px;flex:0 0 40px;border-radius:11px;display:grid;place-items:center;
    background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
  .keys .kico svg{width:20px;height:20px}
  .keys .kbody{flex:1 1 320px;min-width:0}
  @media(max-width:640px){.keys .kico{width:32px;height:32px;flex:0 0 32px;border-radius:9px}.keys .kico svg{width:17px;height:17px}.keys .kbody{flex:1 1 auto}}
  .keys .khead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .keys .kname{font-weight:800;font-size:15.5px}
  .keys .kmask{font-size:13.5px;color:var(--muted);margin-top:3px;direction:ltr;unicode-bidi:isolate;text-align:right}
  .keys .kstats{display:flex;gap:22px;flex-wrap:wrap;margin-top:11px}
  .keys .kstats > div{display:flex;flex-direction:column;gap:2px}
  .keys .kstats span{font-size:12.5px;color:var(--muted)}
  .keys .kstats b{font-size:13.5px;font-weight:800}
  .keys .kbar{height:7px;border-radius:999px;background:var(--bg2);border:1px solid var(--line);margin-top:11px;overflow:hidden}
  .keys .kbar i{display:block;height:100%;background:var(--accent);border-radius:999px;transition:width .3s}
  .keys .kbar.none i{background:var(--muted);opacity:.35}
  .keys .kacts{display:flex;gap:6px;align-items:center;flex:0 0 auto}
  .keys .kbtn{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:9px;
    border:1px solid var(--line2);background:var(--bg2);color:var(--text);font:inherit;font-size:13.5px;
    font-weight:700;cursor:pointer}
  .keys .kbtn svg{width:15px;height:15px}
  .keys .kbtn:hover{border-color:var(--accent);color:var(--accent)}
  .keys .kbtn.danger{color:#ff6b6b;border-color:color-mix(in srgb,#ff6b6b 35%,var(--line2))}
  .keys .kbtn.danger:hover{background:color-mix(in srgb,#ff6b6b 14%,transparent)}
  .keys dialog{border:1px solid var(--line2);border-radius:16px;background:var(--panel);color:var(--text);color-scheme:light;
    padding:0;width:min(480px,calc(100vw - 32px));box-shadow:0 24px 60px rgba(0,0,0,.5)}
  .keys dialog{max-height:calc(100vh - 40px);overflow:auto}
  .keys dialog#guideKey{width:min(640px,calc(100vw - 28px))}
  .keys dialog#guideKey .code pre{white-space:pre-wrap;word-break:break-all}
  .keys dialog::backdrop{background:rgba(6,8,18,.72);backdrop-filter:blur(3px)}
  .keys .dlg{padding:20px 22px 18px}
  .keys .dlg h3{margin:0 0 4px;font-size:18px}
  .keys .dlg .dsub{color:var(--muted);font-size:13.5px;margin:0 0 16px}
  .keys .fld{margin-bottom:13px}
  .keys .fld label{display:block;font-size:13.5px;font-weight:700;margin-bottom:6px}
  .keys .fld input,.keys .fld select{width:100%;height:42px;border-radius:10px;border:1px solid var(--line2);
    background:var(--bg2);color:var(--text);padding:0 12px;font:inherit;font-size:14px}
  .keys .fld .hint{font-size:12.5px;color:var(--muted);margin-top:5px;line-height:1.6}
  .keys .dlgfoot{display:flex;gap:8px;justify-content:flex-start;margin-top:16px}
  .keys .dlgfoot .btn{height:40px;padding:0 20px}
  .keys .customdate{display:none}
  /* نافذة الإنشاء: حالتين في نفس النافذة، بهدوء وترتيب زي المرجع */
  .keys #createKey .dlg{padding:24px 20px 18px}
  .keys #createKey h3{margin:0 0 7px;font-size:19px;line-height:1.35;letter-spacing:-.2px}
  .keys #createKey .ckhead{display:flex;align-items:center;gap:8px}
  .keys #createKey .ckhead svg{width:20px;height:20px;flex:0 0 20px;color:var(--accent)}
  .keys #createKey .dsub{margin:0 0 20px;font-size:13.5px;line-height:1.75;color:var(--muted)}
  .keys #createKey .fld{margin-bottom:16px}
  .keys #createKey .fld label{font-size:13.5px;font-weight:700;margin-bottom:7px;color:var(--text)}
  .keys #createKey .fld input,.keys #createKey .fld select{height:46px;border-radius:11px;background:#F6F8FB;border:1px solid #E6EBF3;box-shadow:none;padding:0 13px}
  .keys #createKey .fld input::placeholder{color:#9AA6B8}
  .keys #createKey .fld input:focus,.keys #createKey .fld select:focus{background:#fff;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}
  .keys #createKey .fld .hint{font-size:12px;color:var(--muted);margin-top:6px;line-height:1.6}
  .keys #createKey .dlgfoot{display:block;margin-top:22px}
  .keys #createKey .dlgfoot .btn-primary{width:100%;height:46px;border-radius:11px;font-size:14px;justify-content:center;box-shadow:0 10px 24px -12px color-mix(in srgb,var(--accent) 70%,transparent)}
  .keys #createKey .dlgfoot .btn[data-close]{display:block;width:100%;height:auto;margin-top:8px;padding:9px 0;background:none;border:0;box-shadow:none;color:var(--muted);font-size:13.5px;font-weight:700}
  .keys #createKey .dlgfoot .btn[data-close]:hover{color:var(--text);background:none}
  .keys .keybox-done{position:relative;background:#F6F8FB;border:1px solid #E6EBF3;border-radius:12px;padding:14px 14px 14px 50px;margin-bottom:4px}
  .keys .keybox-done code{display:block;direction:ltr;unicode-bidi:isolate;text-align:left;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13.5px;line-height:1.7;color:var(--text);white-space:normal;overflow-wrap:anywhere;word-break:break-all;background:none;border:0;padding:0}
  .keys .ckcopy{position:absolute;top:10px;left:10px;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;border:1px solid #E1E8F2;background:#fff;color:#5B6B84;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
  .keys .ckcopy:hover{background:#EEF3FF;border-color:#C9D6FF;color:var(--accent)}
  .keys .ckcopy svg{width:15px;height:15px}
  .keys .ckcopy.done{color:#12B76A;border-color:#BFE9D2;background:#F1FCF6}
  .keys #ckDone .ckfull{width:100%}
  .keys .newkey{border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line2));background:color-mix(in srgb,var(--accent) 10%,var(--panel))}
  </style>
  <div class="keys">
    <div class="khead2">
      <h1>مفاتيح API</h1>
      <span class="muted small">${activeKeys.length} شغال من ${keys.length}</span>
    </div>
    <p class="ksub">أنشئ مفاتيحك، وحدد لكل مفتاح سقف استهلاك ومدة صلاحية — الاستهلاك بيتوقف تلقائيًا لما يوصل السقف.</p>
    <div class="kactsbar">
      <button class="btn btn-primary" type="button" id="openCreate">+ إنشاء مفتاح</button>
      <button class="btn" type="button" id="openGuide">دليل الربط</button>
    </div>
    ${
      newKey
        ? `<div class="card newkey" style="margin-bottom:14px">
      <div class="sec-title"><h2 style="margin:0">مفتاحك الجديد — يظهر مرة واحدة بس</h2></div>
      <div class="keybox"><code>${escapeHtml(newKey)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(newKey)}">نسخ</button>
        <a class="btn btn-sm" href="/playground" data-trykey="${escapeHtml(newKey)}">جرّبه في التجربة</a></div>
      <p class="small muted" style="margin-top:8px">انسخه دلوقتي. لو ضاع، مش هيظهر تاني — لازم تعمل مفتاح جديد.</p>
    </div>`
        : ""
    }
    ${rows}
    <p class="small muted" style="margin-top:12px">بيتحط في الهيدر كده: <span class="mono">Authorization: Bearer &lt;المفتاح&gt;</span>.</p>

  <dialog id="guideKey">
    <div class="dlg">
      <h3>دليل الربط</h3>
      <p class="dsub">كل اللي تحتاجه عشان تربط أدواتك بالبوابة: العنوان، والهيدر، ومثال جاهز للنسخ.</p>
      <div class="fld">
        <label>Base URL (OpenAI SDK / أي أداة متوافقة)</label>
        ${copyField(`${baseUrl}/v1`, "")}
        <div class="hint">لمساري Anthropic و Gemini نفس العنوان بدون <span class="mono">/v1</span>.</div>
      </div>
      <div class="fld">
        <label>هيدر المصادقة</label>
        ${copyField("Authorization: Bearer sk-suly-...", "")}
        <div class="hint">في مسار Anthropic ينفع كمان <span class="mono">x-api-key</span>، وفي Gemini <span class="mono">x-goog-api-key</span>.</div>
      </div>
      <div class="fld">
        <label>مثال جاهز</label>
        ${codeBlock(`curl ${baseUrl}/v1/chat/completions \
  -H "Authorization: Bearer sk-suly-..." \
  -H "Content-Type: application/json" \
  -d '{"model":"suly-onyx-5","messages":[{"role":"user","content":"مرحبا"}]}'`)}
      </div>
      <div class="dlgfoot">
        <a class="btn" href="/docs">التوثيق الكامل</a>
        <button class="btn btn-primary" type="button" data-close>تم</button>
      </div>
    </div>
  </dialog>

  <dialog id="createKey">
    <div class="dlg" id="ckDone" hidden>
      <h3 class="ckhead"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>احفظ مفتاحك الآن</h3>
      <p class="dsub">دي المرة الوحيدة اللي المفتاح هيظهر فيها. انسخه واحفظه في مكان آمن — لو ضاع، مش هيظهر تاني.</p>
      <div class="keybox-done"><code id="ckKey"></code><button class="ckcopy" type="button" id="ckCopy" aria-label="نسخ المفتاح"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6.5 15H5.5A1.5 1.5 0 0 1 4 13.5v-9A1.5 1.5 0 0 1 5.5 3h9A1.5 1.5 0 0 1 16 4.5V5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>
      <div class="dlgfoot"><button class="btn btn-primary ckfull" type="button" id="ckClose">تم الحفظ</button></div>
    </div>
    <form class="dlg" method="post" action="/keys/create">
      <h3>إنشاء مفتاح API جديد</h3>
      <p class="dsub">حدّد اسمًا واضحًا، وسقف استهلاك اختياري، ومدة صلاحية للمفتاح.</p>
      <div class="fld">
        <label for="ckName">اسم المفتاح</label>
        <input id="ckName" name="label" maxlength="40" required placeholder="مثال: production أو test" />
      </div>
      <div class="fld">
        <label for="ckCap">سقف الاستهلاك (ج.م)</label>
        <input id="ckCap" name="cap_egp" inputmode="decimal" placeholder="اتركه فارغًا = بدون حد" />
        <div class="hint">عند وصول استهلاك المفتاح لهذا المبلغ، يتوقف تلقائيًا.</div>
      </div>
      <div class="fld">
        <label for="ckVal">مدة الصلاحية</label>
        <select id="ckVal" name="validity">${validityOptions(false)}</select>
      </div>
      <div class="dlgfoot">
        <button class="btn btn-primary" type="submit">إنشاء</button>
        <button class="btn" type="button" data-close>إلغاء</button>
      </div>
    </form>
  </dialog>

  <dialog id="editKey">
    <form class="dlg" method="post" action="/keys/update">
      <input type="hidden" name="id" value="" />
      <h3>تعديل المفتاح</h3>
      <p class="dsub">عدّل سقف الاستهلاك أو مدة الصلاحية للمفتاح.</p>
      <div class="fld">
        <label for="ekCap">سقف الاستهلاك (ج.م)</label>
        <input id="ekCap" name="cap_egp" inputmode="decimal" placeholder="اتركه فارغًا = بدون حد" />
        <div class="hint">عند وصول استهلاك المفتاح لهذا المبلغ، يتوقف تلقائيًا.</div>
      </div>
      <div class="fld">
        <label for="ekVal">مدة الصلاحية</label>
        <select id="ekVal" name="validity">${validityOptions(true)}</select>
        <input class="customdate" name="custom_date" type="date" style="margin-top:8px" />
      </div>
      <div class="dlgfoot">
        <button class="btn btn-primary" type="submit">حفظ</button>
        <button class="btn" type="button" data-close>إلغاء</button>
      </div>
    </form>
  </dialog>
  </div>

  <script>
  (function () {
    var create = document.getElementById("createKey");
    var edit = document.getElementById("editKey");
    var openBtn = document.getElementById("openCreate");
    if (openBtn && create) openBtn.addEventListener("click", function () { create.showModal(); });
    var guide = document.getElementById("guideKey");
    var guideBtn = document.getElementById("openGuide");
    if (guideBtn && guide) guideBtn.addEventListener("click", function () { guide.showModal(); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-close]"), function (b) {
      b.addEventListener("click", function () { var d = b.closest("dialog"); if (d) d.close(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-edit]"), function (b) {
      b.addEventListener("click", function () {
        if (!edit) return;
        edit.querySelector("[name=id]").value = b.getAttribute("data-edit") || "";
        edit.querySelector("[name=cap_egp]").value = b.getAttribute("data-cap") || "";
        edit.querySelector("[name=validity]").value = "keep";
        var cd = edit.querySelector(".customdate");
        if (cd) { cd.value = b.getAttribute("data-exp") || ""; cd.style.display = "none"; }
        edit.showModal();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-trykey]"), function (a) {
      a.addEventListener("click", function () {
        try { sessionStorage.setItem("suly-pg-key", a.getAttribute("data-trykey") || ""); } catch (e) {}
      });
    });
    // إنشاء المفتاح من غير ما النافذة تقفل: الرد JSON والمفتاح بيترسم جوه نفس النافذة.
    if (create) {
      var ckForm = create.querySelector("form");
      var ckDone = create.querySelector("#ckDone");
      var ckKey = create.querySelector("#ckKey");
      var cpTip = document.createElement("p");
      cpTip.className = "small";
      cpTip.style.cssText = "color:#12B76A;margin:8px 0 0;font-weight:700";
      cpTip.hidden = true;
      var ckErr = document.createElement("p");
      ckErr.className = "small";
      ckErr.style.cssText = "color:#B42318;margin:6px 0 0";
      ckErr.hidden = true;
      if (ckForm) ckForm.appendChild(ckErr);
      if (ckDone) ckDone.appendChild(cpTip);
      var ckReset = function () {
        if (ckDone) ckDone.hidden = true;
        if (ckForm) { ckForm.hidden = false; var b = ckForm.querySelector("button[type=submit]"); if (b) { b.disabled = false; b.textContent = "إنشاء"; } }
        if (ckErr) ckErr.hidden = true;
      };
      var ckOpen = document.getElementById("openCreate");
      if (ckOpen) ckOpen.addEventListener("click", ckReset);
      if (ckForm) ckForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var labelInput = ckForm.querySelector("[name=label]");
        var label = String((labelInput && labelInput.value) || "").trim();
        if (!label) { ckErr.textContent = "اكتب اسم للمفتاح الأول."; ckErr.hidden = false; return; }
        ckErr.hidden = true;
        var btn = ckForm.querySelector("button[type=submit]");
        if (btn) { btn.disabled = true; btn.textContent = "بجهّز المفتاح…"; }
        var body = "label=" + encodeURIComponent(label) +
          "&cap_egp=" + encodeURIComponent(String((ckForm.querySelector("[name=cap_egp]") || {}).value || "")) +
          "&validity=" + encodeURIComponent(String((ckForm.querySelector("[name=validity]") || {}).value || "")) +
          "&custom_date=" + encodeURIComponent(String((ckForm.querySelector("[name=custom_date]") || {}).value || ""));
        fetch("/keys/create", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", "x-keys-dialog": "1" },
          body: body
        })
          .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
          .then(function (res) {
            if (res && res.ok && res.key) {
              if (ckKey) ckKey.textContent = res.key;
              if (ckForm) ckForm.hidden = true;
              if (ckDone) ckDone.hidden = false;
              var cp = create.querySelector("#ckCopy");
              if (cp) {
                cp.onclick = function () {
                  try {
                    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(res.key);
                    else { var t = document.createElement("textarea"); t.value = res.key; document.body.appendChild(t); t.select(); document.execCommand("copy"); document.body.removeChild(t); }
                  } catch (err) {}
                  cp.classList.add("done");
                  if (cpTip) { cpTip.textContent = "تم النسخ ✓"; cpTip.hidden = false; }
                  setTimeout(function () { cp.classList.remove("done"); if (cpTip) cpTip.hidden = true; }, 1800);
                };
              }
              var closeBtn = create.querySelector("#ckClose");
              if (closeBtn) closeBtn.onclick = function () { create.close(); };
            } else {
              if (btn) { btn.disabled = false; btn.textContent = "إنشاء"; }
              ckErr.textContent = (res && res.message) || "مش قادر أعمل مفتاح دلوقتي. جرّب تاني.";
              ckErr.hidden = false;
            }
          })
          .catch(function () {
            if (btn) { btn.disabled = false; btn.textContent = "إنشاء"; }
            ckErr.textContent = "مش قادر أوصل للسيرفر دلوقتي. جرّب تاني بعد لحظة.";
            ckErr.hidden = false;
          });
      });
    }

    var sel = edit && edit.querySelector("[name=validity]");
    var cd2 = edit && edit.querySelector(".customdate");
    if (sel && cd2) {
      var sync = function () { cd2.style.display = sel.value === "custom" ? "block" : "none"; };
      sel.addEventListener("change", sync);
      sync();
    }
  })();
  </script>`;
  return shell({ title: "المفاتيح", user, active: "keys", body });
}

export function accountPage({ user, flash = "", notifCount = 0 }) {
  const google = !!user.google_id;
  const providerIcon = google ? ICON_GOOGLE : ICON_MAIL;
  const providerLabel = google ? "حساب جوجل" : "بريد وكلمة سر";
  const body = `
  <style>
  .acct .acard{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px 18px;margin-bottom:14px}
  .acct .arow{display:flex;align-items:center;gap:12px;padding:13px 0;border-top:1px solid var(--line);flex-wrap:wrap}
  .acct .arow:first-of-type{border-top:0;padding-top:0}
  .acct .arow:last-of-type{padding-bottom:0}
  .acct .alab{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--muted);min-width:118px}
  .acct .alab svg{width:17px;height:17px;flex:0 0 17px;color:var(--accent)}
  .acct .aval{font-weight:800;font-size:15px}
  .acct .amail{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;direction:ltr;
    unicode-bidi:isolate;overflow-wrap:anywhere;font-weight:600}
  .acct .aprov{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--muted);
    border:1px solid var(--line2);border-radius:999px;padding:3px 9px;background:var(--bg2)}
  .acct .aprov svg{width:13px;height:13px;flex:0 0 13px}
  .acct .aform{display:flex;gap:8px;align-items:center;flex:1 1 240px;min-width:0}
  .acct .aform input{flex:1 1 auto;max-width:340px;height:38px}
  .acct .aform button{flex:0 0 auto}
  .acct .asub{font-size:12.5px;color:var(--muted);margin-inline-start:auto}
  @media(max-width:640px){
    .acct .aform{width:100%;margin-inline-start:0}
    .acct .aform input{max-width:none;flex:1 1 140px}
    .acct .asub{margin-inline-start:0;width:100%}
  }
  </style>
  ${flash}
  <div class="acct">
    <div class="sec-title"><h1 style="margin:0">الحساب</h1></div>

    <div class="acard">
      <div class="arow">
        <span class="alab">${ICON_USER}الاسم</span>
        <form class="aform" method="post" action="/account/name">
          <input name="name" value="${escapeHtml(user.name || "")}" placeholder="اسمك" maxlength="40" aria-label="اسم المستخدم">
          <button class="btn btn-sm btn-primary" type="submit">حفظ</button>
        </form>
      </div>
      <div class="arow">
        <span class="alab">${ICON_MAIL}البريد</span>
        <span class="amail">${escapeHtml(user.email)}</span>
        <span class="aprov" title="طريقة الدخول">${providerIcon}${providerLabel}</span>
      </div>
      <div class="arow">
        <span class="alab">${ICON_WALLET}الرصيد</span>
        <span class="aval num">${fmtEgpAuto(user.balance_micros)}</span>
        <a class="btn btn-sm asub" href="/billing">شحن الرصيد</a>
      </div>
      <div class="arow">
        <span class="alab">${ICON_CHART}الحد اليومي</span>
        <span class="aval num">${user.daily_cap_micros > 0 ? fmtEgpAuto(user.daily_cap_micros) : "بدون حد"}</span>
      </div>
      <div class="arow">
        <span class="alab">${ICON_BELL}الإشعارات</span>
        <span class="aval">${notifCount > 0 ? `${notifCount} غير مقروء` : "مفيش جديد"}</span>
        <a class="btn btn-sm asub" href="/notifications">شوف الإشعارات</a>
      </div>
    </div>

    ${
      // لينك لوحة التحكم بيتولد على السيرفر للأدمن بس — مفيش أي حاجة في الـHTML لباقي المستخدمين.
      user.role === "admin"
        ? `<div class="acard">
      <div class="sec-title"><h2>لوحة التحكم</h2><a class="btn btn-sm btn-primary" href="/admin">افتح لوحة التحكم</a></div>
    </div>`
        : ""
    }

    <div class="acard">
      <div class="sec-title"><h2>الخروج</h2><a class="btn btn-sm" href="/logout">خروج من الحساب</a></div>
    </div>
  </div>`;
  return shell({ title: "الحساب", user, active: "account", body });
}

export { NOTIF_KINDS };

export function notificationsPage({ user, items = [], unread = 0, flash = "" }) {
  const rows = items.length
    ? items
        .map((n) => {
          const kind = NOTIF_KINDS[n.kind] || NOTIF_KINDS.free;
          const isNew = !n.read_at;
          return `<div class="nrow${isNew ? " new" : ""}">
            <div class="nmain">
              <div class="ntop">
                <span class="badge ${kind.cls}">${escapeHtml(kind.label)}</span>
                <span class="ntitle">${escapeHtml(n.title)}</span>
                ${isNew ? '<span class="ndot" title="غير مقروء"></span>' : ""}
                <span class="nwhen">${escapeHtml(fmtWhenSeconds(n.created_at))}</span>
              </div>
              ${n.body ? `<div class="nbody">${escapeHtml(n.body)}</div>` : ""}
              ${notifTarget(n.kind, n.link) ? `<a class="nlink" href="${escapeHtml(notifTarget(n.kind, n.link))}">افتح</a>` : ""}
            </div>
            ${isNew ? `<form method="post" action="/notifications/read"><input type="hidden" name="id" value="${escapeHtml(n.id)}"><button class="btn btn-sm" type="submit">مقروء</button></form>` : ""}
          </div>`;
        })
        .join("")
    : `<p class="small muted center" style="margin:22px 0">مفيش إشعارات لسه.</p>`;

  const body = `
  <style>
  .notif .nlist{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:6px 16px;margin-bottom:14px}
  .notif .nrow{display:flex;align-items:flex-start;gap:12px;padding:14px 0;border-top:1px solid var(--line)}
  .notif .nrow:first-child{border-top:0}
  .notif .nrow.new{background:linear-gradient(90deg,transparent,rgba(14,124,107,.04))}
  .notif .nmain{flex:1 1 auto;min-width:0}
  .notif .ntop{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .notif .ntitle{font-weight:800;font-size:14.5px}
  .notif .ndot{width:7px;height:7px;border-radius:50%;background:var(--accent);flex:0 0 7px}
  .notif .nwhen{font-size:12.5px;color:var(--muted);margin-inline-start:auto;direction:ltr;unicode-bidi:isolate}
  .notif .nbody{font-size:13px;color:var(--muted);margin-top:5px;line-height:1.7}
  .notif .nlink{display:inline-block;margin-top:7px;font-size:13.5px;font-weight:700;color:var(--accent);text-decoration:none}
  .notif .nrow form{flex:0 0 auto;margin-top:2px}
  </style>
  ${flash}
  <div class="notif">
    <div class="sec-title"><h1 style="margin:0">الإشعارات</h1>
      ${unread > 0 ? `<form method="post" action="/notifications/read"><input type="hidden" name="all" value="1"><button class="btn btn-sm" type="submit">تحديد الكل كمقروء (${unread})</button></form>` : `<span class="muted small">كله مقروء</span>`}
    </div>
    <div class="nlist">${rows}</div>
  </div>`;
  return shell({ title: "الإشعارات", user, active: "notifications", body });
}

const CAP_TAGS = {
  speed: "سرعة عالية",
  long_context: "سياق طويل",
  reasoning: "تفكير عميق",
  coding: "برمجة ووكلاء",
  arabic: "عربي متقن",
  vision: "يفهم الصور",
};

const STRENGTHS = {
  speed: "ردود سريعة، مناسب للشات والمهام اليومية والتلخيص.",
  long_context: "بيستوعب محادثات ومستندات طويلة من غير ما يضيع السياق.",
  reasoning: "بيحلل المسألة خطوة خطوة قبل ما يرد.",
  coding: "قوي في كتابة ومراجعة الكود وتشغيل الوكلاء.",
  arabic: "أداء عالي في العربية، فصحى ولهجات.",
  vision: "بيقدر يقرأ الصور اللي تبعتها مع الطلب.",
};

export const FAMILY_ICON = {
  onyx: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l7 5-7 13L5 8z"/><path d="M5 8h14"/></svg>',
  apex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l3.2 6.4 7 1-5 4.9 1.2 7-6.4-3.4L5.6 22l1.2-7-5-4.9 7-1z"/></svg>',
};

const MODEL_CSS = `<style>
  .mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(292px,1fr));gap:18px;margin-top:20px}
  .mcard3{position:relative;min-width:0;max-width:100%;display:flex;flex-direction:column;gap:15px;padding:20px 18px 18px;border-radius:20px;
    border:1px solid rgba(255,255,255,.08);
    background:radial-gradient(130% 95% at 50% 0%,#182034 0%,#0D1322 52%,#080C15 100%);
    color:#E8EDF9;box-shadow:0 1px 2px rgba(10,14,26,.35),0 26px 52px -32px rgba(10,14,26,.8);
    transition:border-color .16s ease,box-shadow .16s ease,transform .16s ease}
  .mcard3:hover{border-color:rgba(77,107,254,.5);box-shadow:0 1px 2px rgba(10,14,26,.4),0 30px 62px -28px rgba(77,107,254,.5);transform:translateY(-1px)}
  .m3-top{display:flex;align-items:center;gap:8px}
  .m3-prov{font-size:12px;padding:4px 11px;border-radius:999px;background:rgba(255,255,255,.06);
    border:1px solid rgba(255,255,255,.13);color:#C9D4EA;white-space:nowrap}
  .m3-flag{margin-inline-start:auto;font-size:12px;padding:4px 11px;border-radius:999px;
    background:rgba(16,185,129,.14);border:1px solid rgba(16,185,129,.34);color:#63E3B4;white-space:nowrap;
    display:inline-flex;align-items:center;gap:5px}
  .m3-flag svg.m3-clk{width:12px;height:12px;flex:0 0 12px;display:block}
  .m3-head{display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center}
  .m3-name{font-size:23px;font-weight:800;letter-spacing:-.4px;line-height:1.15;color:#FFFFFF}
  .m3-id{font-size:12.5px;color:#8A96B0;direction:ltr;unicode-bidi:isolate;overflow-wrap:anywhere;
    font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .m3-desc{font-size:13.5px;line-height:1.75;color:#A8B3CA;text-align:center;margin:0}
  .m3-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
  .m3-chip{display:inline-flex;align-items:center;gap:5px;font-size:12px;padding:5px 10px;border-radius:999px;
    background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);color:#C3CDE1}
  .m3-chip svg{width:12px;height:12px;flex:0 0 12px;opacity:.9}
  .m3-price{display:grid;grid-template-columns:1fr 1fr;border-radius:14px;border:1px solid rgba(255,255,255,.09);
    background:rgba(255,255,255,.03);overflow:hidden}
  .m3-price>div{padding:11px 8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center}
  .m3-price>div+div{border-inline-start:1px solid rgba(255,255,255,.09)}
  .m3-plabel{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#98A4BC}
  .m3-pval{font-size:19px;font-weight:800;color:#FFFFFF;letter-spacing:-.3px;direction:ltr;unicode-bidi:isolate}
  .m3-pval.na{font-size:13px;font-weight:700;color:#C9A24B;direction:rtl}
  .m3-punit{font-size:11.5px;color:#7E8AA3}
  .m3-foot{display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:0}
  .m3-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:41px;border-radius:12px;
    font-size:13px;font-weight:700;border:1px solid transparent}
  .mcard3 a.m3-primary{background:linear-gradient(90deg,#3B56D9,#4D6BFE);color:#FFFFFF;box-shadow:0 12px 26px -16px rgba(77,107,254,.95)}
  .mcard3 a.m3-primary:hover{filter:brightness(1.06);color:#FFFFFF}
  .mcard3 a.m3-secondary{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.14);color:#DDE5F5}
  .mcard3 a.m3-secondary:hover{background:rgba(255,255,255,.1);color:#FFFFFF}
  .mctl{display:flex;flex-direction:column;gap:10px;margin-top:18px}
  .mchips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
  .mchip{white-space:nowrap;font:inherit;font-size:13.5px;font-weight:700;padding:8px 14px;border-radius:999px;
    border:1px solid rgba(15,23,42,.12);background:#FFFFFF;color:#3A4763;cursor:pointer}
  .mchip:hover{border-color:rgba(77,107,254,.45);color:#3B56D9}
  .mchip.on{background:linear-gradient(90deg,#3B56D9,#4D6BFE);border-color:transparent;color:#FFFFFF}
  .mctl-row{display:flex;gap:8px;flex-wrap:wrap}
  .mctl-row input{flex:1 1 220px;min-width:0;width:auto}
  .mctl-row select{flex:0 0 210px;width:210px;min-width:0}
  .mempty{display:none}
  .mempty.on{display:block}
  @media(max-width:820px){
    .mgrid{grid-template-columns:1fr;gap:14px}
    .mctl-row input,.mctl-row select{flex:1 1 100%;width:100%}
    .mchips{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden}
  }
  @media(max-width:700px){
    .mcard3{padding:18px 16px 16px;border-radius:18px}
    .m3-name{font-size:21px}
    .m3-desc{min-height:0}
  }
</style>`;

function familyMark(m, families) {
  const fam = families.find((f) => f.name === m.family) || {};
  const icon = FAMILY_ICON[m.family] || FAMILY_ICON.onyx;
  const level = m.level ? `مستوى ${m.level}` : "";
  return `<div class="mfam">${icon}</div>
    <div class="mfam-name"><b>${escapeHtml(fam.label || m.family || "Suly")}</b><span>${escapeHtml(level)}</span></div>`;
}

function badgesFor(models) {
  const pool = models.filter((m) => !m.freeNow);
  const priced = pool.filter((m) => Number.isFinite(m.price_in_egp));
  let cheapest = null;
  if (priced.length) cheapest = priced.reduce((a, b) => (b.price_in_egp < a.price_in_egp ? b : a)).name;
  const maxLevel = Math.max(...pool.map((m) => parseFloat(m.level) || 0));
  const newest = pool.find((m) => (parseFloat(m.level) || 0) === maxLevel);
  const fastest = pool.find((m) => (m.capabilities || []).includes("speed"));
  const out = {};
  for (const m of models) {
    if (m.freeNow) continue;
    if (cheapest && m.name === cheapest) out[m.name] = "الأرخص";
    else if (newest && m.name === newest.name) out[m.name] = "جديد";
    else if (fastest && m.name === fastest.name) out[m.name] = "الأسرع";
  }
  return out;
}

function priceHero(m) {
  const hasIn = Number.isFinite(m.price_in_egp);
  const hasOut = Number.isFinite(m.price_out_egp);
  const big = hasIn ? `${m.price_in_egp.toFixed(2)}` : hasOut ? `${m.price_out_egp.toFixed(2)}` : "—";
  const unit = hasIn || hasOut ? "ج.م لكل مليون توكن" : "السعر بيتحدد قريبًا";
  return `<div class="mprice-hero"><span class="big">${big}</span><span class="unit">${unit}</span></div>`;
}

function pricePair(m) {
  const inP = Number.isFinite(m.price_in_egp) ? `${m.price_in_egp.toFixed(2)} ج.م` : "—";
  const outP = Number.isFinite(m.price_out_egp) ? `${m.price_out_egp.toFixed(2)} ج.م` : "—";
  return `<div class="mpair">
    <div><span class="plabel">إدخال</span><b>${inP}</b></div>
    <div><span class="plabel">إخراج</span><b>${outP}</b></div>
  </div>`;
}

const CAP_ICON = {
  reasoning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5"/><circle cx="12" cy="12" r="3.2"/></svg>',
  speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L4.5 13.5H11l-1 8.5L19 10.5h-6.4z"/></svg>',
  long_context: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5"/><path d="M3 16l9 5 9-5"/></svg>',
  coding: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/></svg>',
  vision: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-4 4 3 3-2 4 3"/></svg>',
  arabic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 16c2.5 0 4-1.6 4-4V7"/><path d="M8 16c2.6 0 4.4-1.4 4.4-3.4"/><path d="M15 8.5c1.8 0 3 1.2 3 3.2 0 2.4-1.6 4.3-4 4.3"/><circle cx="17.6" cy="7" r="1"/></svg>',
};

function capChips(m) {
  const caps = m.capabilities || [];
  if (!caps.length) return '<span class="m3-chip">—</span>';
  return caps
    .map((c) => `<span class="m3-chip">${CAP_ICON[c] || ""}${CAP_TAGS[c] || escapeHtml(c)}</span>`)
    .join("");
}

function priceCell(label, value) {
  const has = Number.isFinite(value);
  const num = has ? Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "غير محدد";
  return `<div>
    <span class="m3-plabel">${label}</span>
    <span class="m3-pval${has ? "" : " na"}">${num}</span>
    <span class="m3-punit">${has ? "ج.م / 1M توكن" : "لسه متحددش"}</span>
  </div>`;
}

export function modelsPage({ user, families = [], models = [], uses = {} }) {
  // ترتيب مقروء: عائلة أونيكس الأول، وبعدها أبيكس، وكل عائلة من الأعلى مستوى للأقل
  const famRank = (m) =>
    String(m.name || "").startsWith("suly-nova") ? -1 : String(m.name || "").startsWith("suly-onyx") ? 0 : String(m.name || "").startsWith("suly-apex") ? 1 : 2;
  const ver = (m) => {
    const hit = String(m.label || m.name || "").match(/(\d+(?:\.\d+)?)/);
    return hit ? parseFloat(hit[1]) : 0;
  };
  const ordered = [...models].sort((a, b) => famRank(a) - famRank(b) || ver(b) - ver(a));
  const badges = badgesFor(ordered);
  const priceOf = (m) => (Number.isFinite(m.price_in_egp) ? Number(m.price_in_egp) : Number.MAX_SAFE_INTEGER);
  const cards = ordered
    .map((m, i) => {
      const free = Boolean(m.freeNow);
      const clockIcon =
        '<svg class="m3-clk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.4V12l3.1 2"/></svg>';
      const flag = free
        ? `<span class="m3-flag">${clockIcon}مجاني</span>`
        : badges[m.name]
          ? `<span class="m3-flag">${badges[m.name]}</span>`
          : "";
      const priceBox = `<div class="m3-price">
          ${priceCell("إدخال", m.price_in_egp)}
          ${priceCell("إخراج", m.price_out_egp)}
        </div>`;
      return `<div class="mcard3" data-family="${escapeHtml(m.family || "")}" data-free="${free ? "1" : "0"}"
        data-price="${priceOf(m)}" data-level="${escapeHtml(String(m.level || ""))}" data-uses="${Number(uses[m.name] || 0)}"
        data-idx="${i}" data-q="${escapeHtml(String((m.label || "") + " " + m.name).toLowerCase())}">
        <div class="m3-top"><span class="m3-prov">Suly Technologies</span>${flag}</div>
        <div class="m3-head">
          <span class="m3-name" dir="ltr">${escapeHtml(m.label || m.name)}</span>
          <span class="m3-id">${escapeHtml(m.name)}</span>
        </div>
        <p class="m3-desc">${escapeHtml(m.description || "")}</p>
        <div class="m3-chips">${capChips(m)}</div>
        ${priceBox}
        <div class="m3-foot">
          <a class="m3-btn m3-primary" href="/playground?model=${encodeURIComponent(m.name)}">تجربة الموديل</a>
          <a class="m3-btn m3-secondary" href="/models/${encodeURIComponent(m.name)}">التفاصيل والكود</a>
        </div>
      </div>`;
    })
    .join("");

  const chips = [`<button type="button" class="mchip on" data-filter="all">الكل</button>`]
    .concat(
      families.map(
        (f) =>
          `<button type="button" class="mchip" data-filter="${escapeHtml(f.name)}">${escapeHtml(f.label || f.name)}</button>`
      )
    )
    .concat([`<button type="button" class="mchip" data-filter="free">المجاني</button>`])
    .join("");

  const body = `${MODEL_CSS}
  <div class="sec-title"><h1 style="margin:0">الموديلات</h1><span class="muted small" id="mcount">${models.length} موديل</span></div>
  <p class="small muted">كل موديل اسمه ثابت عندنا. السعر بالجنيه لكل مليون توكن، ومفتاح واحد بيشتغل على كل الموديلات.</p>
  <div class="mctl">
    <div class="mchips" id="mchips">${chips}</div>
    <div class="mctl-row">
      <input id="mq" type="search" placeholder="ابحث بالاسم أو المعرّف..." autocomplete="off" />
      <select id="msort">
        <option value="default">الترتيب الافتراضي</option>
        <option value="cheap">الأرخص</option>
        <option value="strong">الأقوى</option>
        <option value="used">الأكثر استخدامًا</option>
        <option value="free">المجاني الأول</option>
      </select>
    </div>
  </div>
  <div class="mgrid" id="mgrid">${cards || '<div class="card"><p class="small muted center">مفيش موديلات متاحة دلوقتي.</p></div>'}</div>
  <div class="card mempty" id="mempty"><p class="small muted center" style="margin:0">مفيش موديل مطابق للفلتر ده.</p></div>
  <script>
    (function(){
      var grid=document.getElementById("mgrid");
      if(!grid) return;
      var cards=[].slice.call(grid.querySelectorAll(".mcard3"));
      var chipsBox=document.getElementById("mchips"), q=document.getElementById("mq"),
          sort=document.getElementById("msort"), count=document.getElementById("mcount"), empty=document.getElementById("mempty");
      var filter="all";
      function apply(){
        var term=(q && q.value || "").trim().toLowerCase();
        var shown=0;
        cards.forEach(function(c){
          var okFilter = filter==="all" || (filter==="free" ? c.dataset.free==="1" : c.dataset.family===filter);
          var okTerm = !term || (c.dataset.q||"").indexOf(term)>=0;
          var vis = okFilter && okTerm;
          c.style.display = vis ? "" : "none";
          if(vis) shown++;
        });
        var mode = sort ? sort.value : "default";
        var arr = cards.slice();
        function num(v, d){ var n = parseFloat(v); return isFinite(n) ? n : d; }
        function idxOf(c){ return num(c.dataset.idx, 0); }
        arr.sort(function(a,b){
          var d = 0;
          // المجاني الأول دايمًا في «الأرخص»، وبعدين السعر تصاعدي.
          if(mode==="cheap") d = (a.dataset.free==="1"?-1:num(a.dataset.price, 1e15)) - (b.dataset.free==="1"?-1:num(b.dataset.price, 1e15));
          else if(mode==="strong") d = num(b.dataset.level, 0) - num(a.dataset.level, 0);
          else if(mode==="used") d = num(b.dataset.uses, 0) - num(a.dataset.uses, 0);
          else if(mode==="free") d = (b.dataset.free==="1"?1:0) - (a.dataset.free==="1"?1:0);
          if(d === 0) d = idxOf(a) - idxOf(b);
          return d;
        });
        // الترتيب بيتنفذ بإعادة لصق الكروت في الشبكة نفسها، مش بـstyle.order،
        // عشان يشتغل مهما كان نوع الـlayout.
        arr.forEach(function(c){ grid.appendChild(c); });
        if(count) count.textContent = shown + " موديل";
        if(empty) empty.classList.toggle("on", shown===0);
      }
      if(chipsBox) chipsBox.addEventListener("click", function(e){
        var b=e.target.closest(".mchip"); if(!b) return;
        filter=b.dataset.filter;
        [].forEach.call(chipsBox.querySelectorAll(".mchip"), function(x){ x.classList.toggle("on", x===b); });
        apply();
      });
      if(q) q.addEventListener("input", apply);
      if(sort) sort.addEventListener("change", apply);
      apply();
    })();
  </script>`;
  return shell({ title: "الموديلات", user, active: "models", body });
}

export function modelDetailPage({ user, model, siblings = [], families = [], baseUrl }) {
  const tags = (model.capabilities || []).map((c) => `<span class="mtag">${CAP_TAGS[c] || escapeHtml(c)}</span>`).join("");
  const strengths = (model.capabilities || [])
    .map((c) => `<li>${STRENGTHS[c] || escapeHtml(c)}</li>`)
    .join("");
  const deep = (model.capabilities || []).includes("reasoning");
  const modelId = model.name;
  const py = `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}/v1",
    api_key="sk-suly-YOUR_KEY",
)

r = client.chat.completions.create(
    model="${modelId}",
    messages=[{"role": "user", "content": "اكتب لي فكرة مشروع"}],
)
print(r.choices[0].message.content)`;
  const js = `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${baseUrl}/v1",
  apiKey: "sk-suly-YOUR_KEY",
});

const r = await client.chat.completions.create({
  model: "${modelId}",
  messages: [{ role: "user", content: "اكتب لي فكرة مشروع" }],
});
console.log(r.choices[0].message.content);`;
  const curl = `curl ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "messages": [{"role": "user", "content": "اكتب لي فكرة مشروع"}]
  }'`;
  const similar = siblings.length
    ? siblings
        .map(
          (m) => `<a class="scard" href="/models/${encodeURIComponent(m.name)}">
            <span style="font-weight:700">${escapeHtml(m.label)}</span>
            <span class="mono small muted">${escapeHtml(m.name)}</span>
            <span class="small muted">${escapeHtml(m.description || "")}</span>
          </a>`
        )
        .join("")
    : '<p class="small muted">مفيش نماذج تانية في العائلة دي.</p>';

  const extra = `<style>
    .scard{display:flex;flex-direction:column;gap:4px;border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:14px;background:linear-gradient(180deg,rgba(124,92,255,.06),rgba(255,255,255,.015));color:inherit}
    .blogstrip{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid var(--accent-line);background:var(--accent-soft);border-radius:14px;padding:14px 16px;margin-top:18px;flex-wrap:wrap}
    .dhero{display:flex;flex-direction:column;gap:14px;border:1px solid rgba(255,255,255,.07);border-radius:18px;padding:18px;background:linear-gradient(180deg,rgba(124,92,255,.07),rgba(255,255,255,.015));margin-bottom:14px}
    .mtop{display:flex;align-items:center;gap:10px;min-width:0}
    .mfam{width:40px;height:40px;flex:0 0 40px;border-radius:12px;display:grid;place-items:center;color:#fff;background:linear-gradient(145deg,#4D6BFE,#3B56D9)}
    .mfam svg{width:20px;height:20px;max-width:20px;max-height:20px}
    .mfam-name{display:flex;flex-direction:column;line-height:1.2;min-width:0}
    .mfam-name b{font-size:13.5px;color:#FFFFFF}
    .mfam-name span{font-size:12.5px;color:#98A4BC}
    .mprice-hero .big{font-size:24px;font-weight:800;color:#fff}
    .mprice-hero .unit{font-size:12.5px;color:#98A4BC}
    .mpair{display:flex;gap:18px}
    .mpair .plabel{font-size:12px;color:#98A4BC}
    .mpair b{font-size:13.5px;color:#fff}
    .mtags{display:flex;gap:6px;flex-wrap:wrap}
    .mtag{font-size:12px;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);color:#C3CDE1}
    @media(max-width:820px){.mtop{flex-wrap:wrap}}
  </style>`;

  const anon = !user;
  const allModelsHref = anon ? "/#prices" : "/models";
  const allModelsLabel = anon ? "→ الموديلات والأسعار" : "→ كل الموديلات";
  const tryHref = anon ? "/signup" : `/playground?model=${encodeURIComponent(model.name)}`;
  const tryLabel = anon ? "اعمل حساب وجرّب" : "افتح التجربة";
  const priceLine = (() => {
    const i = Number(model.price_in_egp);
    const o = Number(model.price_out_egp);
    if (!Number.isFinite(i) || i <= 0) return "السعر لسه بيتحدد.";
    const f = (v) => Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `السعر بالجنيه المصري لكل مليون توكن: ${f(i)} إدخال و${f(o)} إخراج.`;
  })();
  const metaDescription = `${model.label} (${model.name}) على بوابة Suly AI: ${String(model.description || "").trim()} ${priceLine} متوافق مع OpenAI.`;
  // الصفحة العامة خلفيتها فاتحة، وكارت الموديل وأزراره متعملين للوحة الداكنة — بنظبطهم للزائر بس.
  const lightFix = anon
    ? `<style>
    .mgradient{background:linear-gradient(90deg,#3B56D9,#4D6BFE);color:#fff;border-radius:10px;padding:10px 16px;font-weight:800;text-decoration:none;display:inline-block}
    .scard{border-color:#E3E7F2;background:#fff;color:#1B2334}
    .scard .muted{color:#5F6571}
  </style>`
    : "";
  const body = `${MODEL_CSS}${extra}${lightFix}
  <a class="small muted" href="${allModelsHref}">${allModelsLabel}</a>
  <div class="sec-title" style="margin-top:10px"><h1 style="margin:0">${escapeHtml(model.label)}</h1></div>
  <p class="small muted">${escapeHtml(model.description || "")}</p>

  <div class="mcard3" style="margin-bottom:14px">
    <div class="m3-top"><span class="m3-prov">Suly Technologies</span>${badgesFor([model])[model.name] ? `<span class="m3-flag">${badgesFor([model])[model.name]}</span>` : ""}</div>
    <div class="mtop">${familyMark(model, families)}</div>
    <div class="m3-head">
      <span class="m3-name" dir="ltr">${escapeHtml(model.label || model.name)}</span>
      <span class="m3-id">${escapeHtml(model.name)}</span>
    </div>
    <p class="m3-desc">${escapeHtml(model.description || "")}</p>
    <div class="m3-chips">${capChips(model)}</div>
    <div class="m3-price">
      ${priceCell("إدخال", model.price_in_egp)}
      ${priceCell("إخراج", model.price_out_egp)}
    </div>
  </div>

  <div class="card">
    <div class="sec-title"><h2>معرّف الموديل</h2></div>
    ${codeBlock(modelId)}
    <p class="small muted">استخدم المعرّف ده زي ما هو في حقل <span class="mono">model</span>.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>بيتفوق في إيه</h2></div>
    <div class="mtags" style="display:flex;gap:6px;flex-wrap:wrap">${tags || '<span class="muted small">—</span>'}</div>
    <ul class="small muted" style="margin:12px 0 0;padding-inline-start:20px">${strengths || "<li>—</li>"}</ul>
  </div>

  <div class="card">
    <div class="sec-title"><h2>موديل تفكير عميق؟</h2><span class="badge ${deep ? "ok" : ""}">${deep ? "أيوه" : "لأ"}</span></div>
    <p class="small">${deep
      ? "أيوه — الموديل ده بيحسب خطوات التفكير قبل ما يكتب الرد. التوكنز اللي بيصرفها في التفكير بتتحسب على سعر الإخراج، فخلّي بالك من التكلفة في الطلبات الطويلة."
      : "لأ — بيرد على طول من غير سلسلة تفكير مطوّلة، وده بيخليه أسرع وأرخص في الاستخدام اليومي."}</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>السعر</h2><span class="small muted">لكل مليون توكن، بالجنيه المصري</span></div>
    <p class="small muted">مفتاح واحد لكل النماذج — نفس المفتاح بيشتغل على كل موديلات سولي، من غير ما تعمل مفتاح جديد لكل موديل.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>المكتبات الرسمية</h2><span class="small muted">متوافق مع OpenAI SDK</span></div>
    <h3 class="small" style="margin:6px 0">Python</h3>${codeBlock(py)}
    <h3 class="small" style="margin:14px 0 6px">JavaScript</h3>${codeBlock(js)}
    <h3 class="small" style="margin:14px 0 6px">cURL</h3>${codeBlock(curl)}
  </div>

  <div class="card">
    <div class="sec-title"><h2>جرّب قبل ما تبني</h2><a class="mgradient" href="${tryHref}">${tryLabel}</a></div>
    <p class="small muted">اكتب رسالة وشوف الرد والتكلفة بالجنيه قبل ما تكتب سطر كود.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>نماذج مشابهة</h2></div>
    <div class="grid c2">${similar}</div>
  </div>

  <a class="blogstrip" href="${allModelsHref}">
    <span class="small">اقرأ أيضًا: مقارنات أفضل نماذج الذكاء الاصطناعي لدينا وأسعارها بالجنيه</span>
    <span class="btn btn-sm">اقرأ</span>
  </a>`;
  return shell({
    title: `${model.label} — سعر الموديل وطريقة الاستخدام`,
    user,
    active: "models",
    body,
    path: `/models/${encodeURIComponent(model.name)}`,
    description: metaDescription,
    seo: { descEn: `${model.label} on the Suly AI gateway: price in EGP per 1M tokens and usage examples.`, jsonLd: modelsLd([model]) },
  });
}

export function playgroundPage({ user, models }) {
  const options = models
    .map((m) => {
      const free = m.freeNow ? " — مجاني" : "";
      return `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)} — ${escapeHtml(m.label)}${free}</option>`;
    })
    .join("");
  const meta = models.map((m) => ({
    n: m.name,
    f: Boolean(m.freeNow),
    i: Number.isFinite(m.price_in_egp) ? Number(m.price_in_egp).toFixed(2) : "",
    o: Number.isFinite(m.price_out_egp) ? Number(m.price_out_egp).toFixed(2) : "",
  }));
  const body = `
  <style>${MD_CSS}
  .chat .msg.md{width:100%;max-width:88%}
  .pgfree{margin-top:10px;padding:10px 12px;border-radius:11px;border:1px solid rgba(52,211,153,.30);
    background:rgba(52,211,153,.10);color:var(--ok);font-size:13.5px;line-height:1.9}
  .pgfree b{font-weight:800}</style>
  <div class="sec-title"><h1 style="margin:0">التجربة السريعة</h1><span class="muted small">جرّب الموديلات من غير كود</span></div>
  <div class="card" style="margin-bottom:12px">
    <label for="pg-model">الموديل</label>
    <select id="pg-model">${options}</select>
    <div class="pgfree" id="pg-free" hidden></div>
  </div>
  <div class="card">
    <div class="chat" id="pg-chat">
      <div class="chat-empty" id="pg-empty">اكتب رسالتك وابدأ المحادثة</div>
    </div>
    <form id="pg-form" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
      <input id="pg-input" placeholder="اكتب رسالتك (Enter للإرسال)" style="flex:1;min-width:200px" autocomplete="off" />
      <button class="btn btn-primary" type="submit" id="pg-send">إرسال</button>
    </form>
    <p class="small muted" style="margin-top:8px" id="pg-note">الاستهلاك بيتخصم من رصيدك زي الـ API بالظبط.</p>
  </div>
  <script>
    (function(){
      ${MD_JS}
      var form=document.getElementById("pg-form"), input=document.getElementById("pg-input"),
          chat=document.getElementById("pg-chat"), empty=document.getElementById("pg-empty"),
          send=document.getElementById("pg-send"), note=document.getElementById("pg-note"),
          model=document.getElementById("pg-model"), history=[],
          freeBox=document.getElementById("pg-free"), MODELS=${JSON.stringify(meta)};
      function renderFree(){
        var m=null;
        for(var i=0;i<MODELS.length;i++){ if(MODELS[i].n===model.value){ m=MODELS[i]; break; } }
        if(!m||!m.f){ freeBox.hidden=true; freeBox.textContent=""; return; }
        freeBox.hidden=false; freeBox.textContent="";
        var b=document.createElement("b");
        b.textContent="مجاني دلوقتي";
        freeBox.appendChild(b);
        freeBox.appendChild(document.createTextNode(" — الطلبات بتتخصم بصفر."));
        freeBox.appendChild(document.createElement("br"));
        freeBox.appendChild(document.createTextNode("بعد كده: "+(m.i||"-")+" ج.م داخل / "+(m.o||"-")+" ج.م خارج لكل مليون توكن."));
      }
      model.addEventListener("change", renderFree);
      renderFree();
      function bubble(cls, text){
        if(empty){empty.remove();empty=null;}
        var d=document.createElement("div"); d.className="msg "+cls;
        if(cls==="bot"&&text!==undefined&&text!==null){d.className="msg bot md"; d.innerHTML=mdToHtml(text);}
        else{d.textContent=text;}
        chat.appendChild(d); return d;
      }
      form.addEventListener("submit", async function(e){
        e.preventDefault();
        var text=(input.value||"").trim(); if(!text) return;
        input.value=""; bubble("user", text);
        history.push({role:"user", content:text});
        send.disabled=true; var wait=bubble("bot","...");
        try{
          var r=await fetch("/playground",{method:"POST",headers:{"content-type":"application/json"},
            body:JSON.stringify({model:model.value, messages:history})});
          var j=await r.json();
          if(!r.ok){ wait.textContent = j.error && j.error.message ? j.error.message : "حصل خطأ."; return; }
          wait.className="msg bot md"; wait.innerHTML=mdToHtml(j.text);
          history.push({role:"assistant", content:j.text});
          note.textContent = "التكلفة " + j.cost_egp + " — التوكنز: " + j.usage.prompt_tokens + " داخل / " + j.usage.completion_tokens + " خارج — الرصيد المتبقي " + j.balance_egp;
        }catch(err){ wait.textContent="مش قادرين نوصل للسيرفر."; }
        finally{ send.disabled=false; input.focus(); }
      });
    })();
  </script>`;
  return shell({ title: "التجربة", user, active: "playground", body });
}

// ---------- الرصيد والشحن ----------

const TOPUP_STATUS = {
  pending: ['<span class="badge warn">بانتظار التحويل</span>', "سجّلنا طلبك، محتاج تحوّل المبلغ وترفع الإيصال"],
  review: ['<span class="badge warn">جاري المراجعة</span>', "الإيصال وصل — الطلب جاري المراجعة"],
  approved: ['<span class="badge ok">اتوافق</span>', "الرصيد اتضاف"],
  rejected: ['<span class="badge bad">مرفوض</span>', "الطلب اترفض"],
  canceled: ['<span class="badge">ملغي</span>', "إنت لغيت الطلب"],
};


const BILLING_CSS = `<style>
.fieldlabel{display:block;font-size:13.5px;font-weight:700;color:var(--text);margin:0 0 8px}
.amt-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.amt{min-width:78px;height:42px;padding:0 14px;border-radius:11px;border:1px solid var(--line2);background:var(--bg2);
  color:var(--text);font:inherit;font-size:14px;font-weight:700;cursor:pointer;direction:ltr}
.amt:hover{border-color:var(--accent-line);background:var(--panel2)}
.amt.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.amt-custom{flex:1 1 160px;min-width:150px}
.amt-custom input{height:42px;width:100%}
.pay-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.pay-opt{display:flex;align-items:flex-start;gap:9px;padding:11px 12px;border:1px solid var(--line2);border-radius:12px;
  background:var(--bg2);cursor:pointer;margin:0}
.pay-opt input{margin:2px 0 0;width:16px;height:16px;flex:0 0 16px;accent-color:var(--accent)}
.pay-opt span{display:flex;flex-direction:column;gap:2px;min-width:0}
.pay-opt b{font-size:13px;color:var(--text);font-weight:700}
.pay-opt small{font-size:12px;color:var(--muted);line-height:1.5}
.pay-opt:has(input:checked){border-color:var(--accent);background:var(--accent-soft)}
.btn-lg{height:50px;padding:0 26px;border-radius:13px;font-size:15px;font-weight:800;width:100%;max-width:320px}
.openrow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.openrow>div{display:flex;flex-direction:column;gap:3px;min-width:0}
.openrow b{font-size:14.5px;color:var(--text)}
.okhead{font-size:15px;font-weight:800;color:var(--ok)}
.paybox{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.copyrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 11px;border:1px solid var(--line);
  border-radius:11px;background:var(--panel2)}
.copyrow code{flex:1 1 180px;min-width:0;font-family:ui-monospace,Menlo,monospace;font-size:13.5px;color:var(--text);
  overflow-wrap:anywhere}
.copybtn{height:30px;padding:0 11px;border-radius:8px;border:1px solid var(--line2);background:var(--bg2);
  color:var(--text);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.copybtn:hover{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent)}
.noticebox{padding:11px 12px;border-radius:11px;border:1px solid rgba(180,120,20,.28);background:rgba(245,185,66,.12);
  color:var(--warn);font-size:13.5px;line-height:1.8}
.proofdone{padding:11px 12px;border-radius:11px;border:1px solid rgba(16,185,129,.25);background:rgba(16,185,129,.10);
  color:var(--ok);font-size:13.5px;font-weight:600}
.proofdrop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:22px 14px;
  border:1.5px dashed var(--line2);border-radius:14px;background:var(--panel2);cursor:pointer;text-align:center}
.proofdrop:hover{border-color:var(--accent-line);background:var(--accent-soft)}
.proofdrop span{font-size:13.5px;font-weight:700;color:var(--text)}
.proofdrop small{font-size:12.5px;color:var(--muted)}
.proofprev{margin-top:10px}
.proofprev img{max-width:100%;max-height:260px;border-radius:12px;border:1px solid var(--line);display:block}
@media(max-width:820px){
  .pay-row{grid-template-columns:1fr}
  .openrow{grid-template-columns:1fr 1fr}
  .amt{min-width:0;flex:1 1 calc(33% - 8px);padding:0 8px}
  .btn-lg{max-width:none}
}
</style>`;

function topupBadge(status) {
  return (TOPUP_STATUS[status] || TOPUP_STATUS.pending)[0];
}
function topupHint(status) {
  return (TOPUP_STATUS[status] || TOPUP_STATUS.pending)[1];
}

const EGP_UNIT = '<span style="font-size:15px;font-weight:600;color:var(--muted)">ج.م</span>';

/** خلية وقت: التاريخ فوق والساعة تحت، عشان الجدول يفضل جوه الكارت على الموبايل */
function whenText(iso) {
  return `<span dir="ltr">${escapeHtml(fmtWhen(iso))}</span>`;
}

function whenCell(iso) {
  const parts = fmtWhen(iso).split(" ");
  const d = parts[0] || "";
  const t = parts[1] || "";
  return `<span dir="ltr" style="white-space:nowrap">${escapeHtml(d)}</span><br><span dir="ltr" style="white-space:nowrap">${escapeHtml(t)}</span>`;
}

// رقم المحفظة للنسخ: أرقام إنجليزي بس، بدون مسافات أو شرطات أو أرقام عربية.
function plainDigits(v) {
  return String(v == null ? "" : v)
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[^\d+]/g, "");
}

export function billingPage({ user, todaySpend = 0, packages = [], pending = null, history = [], payInfo = {}, flash = "" }) {
  const wanted = (packages.length ? packages.map((p) => p.egp) : [50, 100, 200, 500, 1000]).filter(
    (v) => v >= TOPUP_MIN_EGP && v <= TOPUP_MAX_EGP
  );
  const presets = wanted.length ? wanted : [50, 100, 200, 500, 1000];
  const walletReady = Boolean(payInfo.pay_wallet_number);
  const walletDigits = plainDigits(payInfo.pay_wallet_number);
  // الشروط اللي بتخص الفلوس — لينك مباشر جنب الشحن.

  const statusInfo = (st) =>
    st === "approved"
      ? { label: "ناجح", cls: "ok" }
      : st === "rejected"
        ? { label: "مرفوض", cls: "bad" }
        : st === "canceled"
          ? { label: "ملغي", cls: "" }
          : { label: "جاري المراجعة", cls: "warn" };

  const histRows = history.length
    ? history
        .map((t) => {
          const st = statusInfo(t.status);
          return `<div class="hrow">
            <div class="hicon">${ICON_COIN}</div>
            <div class="hmain">
              <div class="htop"><b>${fmtEgpRaw(t.amount_egp)} ج.م</b><span class="badge ${st.cls}">${st.label}</span></div>
              <div class="hsub">${escapeHtml(methodLabel(t.method) || "فودافون كاش")} · ${whenText(t.decided_at || t.created_at)}${t.code ? ` · <span class="mono" dir="ltr">${escapeHtml(t.code)}</span>` : ""}</div>
              ${t.status === "rejected" && t.reject_reason ? `<div class="hreason">سبب الرفض: ${escapeHtml(t.reject_reason)}</div>` : ""}
            </div>
          </div>`;
        })
        .join("")
    : `<p class="small muted center" style="margin:20px 0">مفيش عمليات شحن لسه.</p>`;

  const pendingCard = pending
    ? `<div class="bcard">
        <div class="hicon">${ICON_COIN}</div>
        <div class="hmain">
          <div class="htop"><b>طلب شحن مفتوح</b><span class="badge warn">${pending.status === "review" ? "جاري المراجعة" : "بانتظار التحويل"}</span></div>
          <div class="hsub">${fmtEgpRaw(pending.amount_egp)} ج.م · ${escapeHtml(pending.code || pending.id.slice(-6))}</div>
          <div class="hsub" style="margin-top:8px">${pending.status === "review" ? "الإيصال وصل — الرصيد بيتضاف أول ما الطلب يتراجع." : "لسه محتاج تحوّل المبلغ وترفع الإيصال."}</div>
          <form method="post" action="/billing/topup/cancel" style="margin-top:10px">
            <input type="hidden" name="ref" value="${escapeHtml(pending.code || pending.id)}">
            <button class="btn btn-sm btn-danger" type="submit">إلغاء الطلب</button>
          </form>
        </div>
      </div>`
    : "";

  const amountBtns = presets.map((egp) => `<button class="amt" type="button" data-amt="${egp}" aria-label="${egp} جنيه"><b>${egp}</b></button>`).join("");
  const minTxt = Number(TOPUP_MIN_EGP).toFixed(2);
  const maxTxt = String(TOPUP_MAX_EGP).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + ".00";

  const body = `
  <style>
  .bill .bhead{margin-bottom:14px}
  .bill .bhead h1{margin:0 0 10px;font-size:26px;line-height:1.2}
  .bill .bhead .btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 26px;
    font-size:15px;font-weight:800;border-radius:12px;box-shadow:0 10px 22px -12px var(--accent)}
  .bill .btiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:16px}
  .bill .btile{padding:14px;border-radius:16px;border:1px solid var(--line);background:var(--panel);box-shadow:0 1px 2px rgba(16,24,40,.04)}
  .bill .btile .btop{display:flex;align-items:center;gap:8px;margin-bottom:7px}
  .bill .btile .bi{width:28px;height:28px;flex:0 0 28px;border-radius:9px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}
  .bill .btile .bi svg{width:16px;height:16px}
  .bill .btile .bl{font-size:12px;color:var(--muted)}
  .bill .btile .bv{font-size:20px;font-weight:800;letter-spacing:-.4px;line-height:1.3}
  .bill .btile .bh{font-size:12.5px;color:var(--muted);margin-top:4px}
  .bill .bcard{display:flex;gap:13px;align-items:flex-start;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:15px 16px;margin-bottom:14px}
  .bill .hicon{width:38px;height:38px;flex:0 0 38px;border-radius:11px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}
  .bill .hicon svg{width:19px;height:19px}
  .bill .hmain{min-width:0;flex:1 1 auto}
  .bill .htop{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:15px}
  .bill .hsub{font-size:13.5px;color:var(--muted);margin-top:5px}
  .bill .hreason{margin-top:7px;font-size:13.5px;background:rgba(229,72,77,.08);border:1px solid rgba(229,72,77,.22);color:#A8304A;border-radius:10px;padding:7px 10px;line-height:1.7}
  .bill .hlist .hrow{display:flex;gap:13px;align-items:flex-start;padding:13px 0;border-top:1px solid var(--line)}
  .bill .hlist .hrow:first-child{border-top:0;padding-top:2px}
  .bill .sec-title h2{margin:0}
  .tmodal{position:fixed;inset:0;z-index:2000;display:none;align-items:center;justify-content:center;padding:16px;
    background:rgba(12,18,32,.55);backdrop-filter:blur(3px)}
  .tmodal.on{display:flex}
  .tbox{width:100%;max-width:520px;max-height:92vh;overflow:auto;background:var(--panel);border-radius:20px;
    border:1px solid var(--line);box-shadow:0 30px 80px -30px rgba(12,18,32,.6);padding:18px}
  .tbox .thead{display:flex;align-items:center;gap:10px;margin-bottom:6px}
  .tbox .thead h2{margin:0;font-size:19px}
  .tbox .thead button{margin-inline-start:auto;border:1px solid var(--line2);background:var(--bg2);color:var(--muted);
    width:32px;height:32px;border-radius:9px;cursor:pointer;font-size:15px;line-height:1}
  .tstep{font-size:13.5px;font-weight:800;color:var(--muted);margin:16px 0 8px}
  .paypick{display:flex;align-items:center;gap:10px;border:1px solid var(--accent-line);background:var(--accent-soft);
    border-radius:12px;padding:10px 12px;cursor:pointer}
  .paypick input{width:16px;height:16px;accent-color:var(--accent)}
  .paypick .pico{width:30px;height:30px;flex:0 0 30px;border-radius:9px;display:grid;place-items:center;background:var(--panel);color:var(--accent)}
  .paypick .pico svg{width:17px;height:17px}
  .paypick b{display:block;font-size:14px}
  .paypick small{display:block;font-size:12.5px;color:var(--muted);margin-top:2px}
  .paynum{display:flex;align-items:center;gap:10px;margin:10px 0 0;padding:10px 12px;border:1px dashed var(--accent-line);border-radius:12px;background:var(--panel)}
  .paynum .plab{font-size:12.5px;color:var(--muted);white-space:nowrap}
  .paynum .pval{flex:1 1 auto;min-width:0;font-size:16px;font-weight:700;letter-spacing:.5px;direction:ltr;text-align:left;unicode-bidi:isolate;color:var(--text)}
  .paynum .copybtn{flex:0 0 auto;height:34px;padding:0 14px;border-radius:9px;border:1px solid var(--accent);background:var(--accent);color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:background .15s ease,border-color .15s ease}
  .paynum .copybtn:hover{filter:brightness(.95)}
  .paynum .copybtn.on{background:#1F9D55;border-color:#1F9D55}
  @media (max-width:420px){.paynum{flex-wrap:wrap;gap:8px}.paynum .pval{font-size:15px;flex:1 1 100%;order:3}.paynum .copybtn{height:32px;padding:0 12px}}
  .amt-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .amt-grid .amt{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;height:54px;
    border:1px solid var(--line2);background:var(--bg2);border-radius:12px;cursor:pointer;font:inherit;color:var(--text)}
  .amt-grid .amt b{font-size:15px;font-weight:800}
  .amt-grid .amt small{font-size:11.5px;color:var(--muted)}
  .amt-grid .amt.on{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}
  .amt-grid .amt-custom input{height:54px;text-align:center;font-weight:700}
  .tbox .tsub{font-size:13px;color:var(--muted);margin:0 0 4px;line-height:1.6}
  .tbox textarea{width:100%;min-height:62px;padding:10px 12px;border-radius:11px;border:1px solid var(--line2);background:var(--bg2);font:inherit;font-size:14px;color:var(--text);resize:vertical;box-sizing:border-box}
  .tbox .amt-row{margin-top:8px}
  .tbox .qchips{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
  .tbox .qchips .amt{min-width:0;height:40px;padding:0;justify-content:center}
  .tbox .qchips .amt b{font-size:14px;font-weight:800}
  .tbox .tstep{margin:14px 0 6px}
  .paynum{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 10px}
  .paynum .plab{grid-column:1 / -1;font-size:12.5px;color:var(--muted)}
  .paynum .pval{grid-column:1;font-size:19px;font-weight:800;letter-spacing:1px;direction:ltr;text-align:left;unicode-bidi:isolate}
  .paynum .copybtn{grid-column:2;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px}
  .paynum .copybtn svg{width:15px;height:15px;flex:0 0 15px}
  @media(max-width:420px){.paynum .pval{font-size:17px;order:0;flex:0 1 auto;width:auto}.paynum .copybtn{height:34px;padding:0 10px;order:0}}
  .filebox{display:flex;align-items:center;gap:10px;border:1px dashed var(--line2);border-radius:12px;padding:12px;cursor:pointer;background:var(--bg2)}
  .filebox input{position:absolute;opacity:0;width:1px;height:1px}
  .filebox span{font-size:13.5px;color:var(--muted)}
  .filebox.has{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}
  .tprev{margin-top:10px;width:100%;max-height:190px;object-fit:cover;border-radius:12px;border:1px solid var(--line)}
  .tbox .btn-send{width:100%;margin-top:16px}
  .tbox .tn {color:#fff;background:var(--accent);border-color:var(--accent)}
  /* الموبايل: كل حاجة مقاس متوسط — عناوين ومسافات وأزرار ومدخلات أصغر عشان الصفحة تبقى مقروءة بدل ما تبقى ضخمة. */
  @media(max-width:640px){
    .bill .bhead{margin-bottom:10px}
    .bill .bhead h1{font-size:19px;margin:0 0 8px}
    .bill .bhead .btn{min-height:38px;padding:0 16px;font-size:13.5px;border-radius:10px;box-shadow:none}
    .bill .btiles{grid-template-columns:1fr;gap:8px;margin-bottom:10px}
    .bill .btile{padding:10px 12px;border-radius:12px}
    .bill .btile .btop{gap:6px;margin-bottom:4px}
    .bill .btile .bi{width:22px;height:22px;flex:0 0 22px;border-radius:7px}
    .bill .btile .bi svg{width:13px;height:13px}
    .bill .btile .bl{font-size:11px}
    .bill .btile .bv{font-size:17px}
    .bill .btile .bh{font-size:11px;margin-top:2px}
    .bill .bcard{padding:10px 12px;border-radius:12px;gap:9px;margin-bottom:10px}
    .bill .hicon{width:28px;height:28px;flex:0 0 28px;border-radius:8px}
    .bill .hicon svg{width:14px;height:14px}
    .bill .htop{font-size:13px;gap:6px}
    .bill .hsub{font-size:11.5px;margin-top:3px}
    .bill .hlist .hrow{padding:9px 0;gap:9px}
    .bill .sec-title h2{font-size:15px}
    .tmodal{padding:8px}
    .tbox{padding:12px 12px 72px;border-radius:14px;max-height:94vh}
    .tbox .thead{margin-bottom:4px}
    .tbox .thead h2{font-size:16px}
    .tbox .thead button{width:28px;height:28px;border-radius:8px;font-size:13px}
    .tbox .tsub{font-size:11.5px;line-height:1.55;margin:0}
    .tstep{font-size:11.5px;margin:10px 0 5px}
    .tbox input{height:40px;font-size:14px;padding:0 10px;border-radius:10px}
    .tbox textarea{min-height:48px;font-size:13px;padding:8px 10px;border-radius:10px}
    .amt-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
    .amt-grid .amt{height:40px;border-radius:10px}
    .amt-grid .amt b{font-size:12.5px}
    .amt-grid .amt small{font-size:10px}
    .amt-grid .amt-custom input{height:40px;font-size:13.5px}
    .tbox .qchips{grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
    .tbox .qchips .amt{height:34px}
    .tbox .qchips .amt b{font-size:12px}
    .paypick{padding:8px 10px;border-radius:10px;gap:8px}
    .paypick .pico{width:24px;height:24px;flex:0 0 24px;border-radius:7px}
    .paypick .pico svg{width:14px;height:14px}
    .paypick b{font-size:12.5px}
    .paypick small{font-size:11px;margin-top:1px}
    .paynum{padding:8px 10px;border-radius:10px;margin-top:8px;gap:2px 8px}
    .paynum .plab{font-size:11px}
    .paynum .pval{font-size:16px}
    .paynum .copybtn{height:30px;padding:0 10px;font-size:12px}
    .filebox{padding:9px 10px;border-radius:10px}
    .filebox span{font-size:12px}
    .tbox .btn-send{margin-top:12px;min-height:40px;font-size:13.5px}
    .tbox .small{font-size:11.5px}
  }
  </style>
  ${flash}
  <div class="bill">
    <div class="bhead">
      <h1>الرصيد والشحن</h1>
      <button class="btn btn-primary" type="button" id="openTopup"${pending ? " disabled" : ""}>اشحن الآن</button>
    </div>

    <div class="btiles">
      <div class="btile">
        <div class="btop"><span class="bi">${ICON_WALLET}</span><span class="bl">الرصيد الحالي</span></div>
        <div class="bv">${fmtEgpNumber(user.balance_micros)} ${EGP_UNIT}</div>
        <div class="bh">متاح للطلبات دلوقتي</div>
      </div>
      <div class="btile">
        <div class="btop"><span class="bi">${ICON_CHART}</span><span class="bl">استهلاك النهارده</span></div>
        <div class="bv">${fmtEgpNumber(todaySpend)} ${EGP_UNIT}</div>
        <div class="bh">من أول اليوم بتوقيت القاهرة</div>
      </div>
    </div>

    ${pendingCard}

    <div class="card">
      <div class="sec-title"><h2>سجل الشحن</h2><span class="small muted">آخر العمليات</span></div>
      <div class="hlist">${histRows}</div>
    </div>
  </div>

  <div class="tmodal" id="tmodal" aria-hidden="true">
    <div class="tbox" role="dialog" aria-modal="true" aria-label="شحن رصيد">
      <div class="thead"><h2>اشحن رصيدك</h2><button type="button" id="tclose" aria-label="إغلاق">✕</button></div>
      <p class="tsub">اختار المبلغ ووسيلة الدفع، حوّل المبلغ، وبعدين اكتب الرقم اللي حوّلت منه.</p>
      <form method="post" action="/billing/topup/submit" id="tform">
        <div class="tstep">المبلغ (ج.م)</div>
        <input id="amtInput" name="amount" inputmode="decimal" autocomplete="off" placeholder="مثال: 100" dir="ltr" aria-label="المبلغ بالجنيه" required>
        <div class="amt-row qchips">${amountBtns}</div>
        <p class="small muted" style="margin:8px 0 0">أقل مبلغ للشحن: ${minTxt} ج.م — أقصى مبلغ: ${maxTxt} ج.م</p>

        <div class="tstep">وسيلة الدفع</div>
        <label class="paypick">
          <input type="radio" name="method" value="wallet" checked>
          <span class="pico">${ICON_WALLET}</span>
          <span><b>محفظة إلكترونية</b><small>حوّل وابعت رقم اللي حوّلت منه</small></span>
        </label>

        ${
          walletReady
            ? `<div class="paynum">
          <span class="plab">حوّل المبلغ إلى هذا الرقم/الحساب</span>
          <span class="pval mono" dir="ltr">${escapeHtml(walletDigits)}</span>
          <button type="button" class="copybtn" id="copyWallet" data-copy="${escapeHtml(walletDigits)}" aria-label="انسخ رقم المحفظة">${ICON_COPY}<span id="copyLabel">نسخ</span></button>
        </div>
        <p class="small muted" style="margin:8px 0 0">حوّل وابعت رقم اللي حوّلت منه.</p>`
            : `<p class="small muted" style="margin:8px 0 0">بيانات المحفظة هتظهر بعد تأكيد بريدك.</p>`
        }

        <div class="tstep">الرقم الذي حوّلت منه</div>
        <input id="senderInput" name="sender" inputmode="numeric" maxlength="11" autocomplete="off" placeholder="01xxxxxxxxx" dir="ltr" required>
        <p class="small muted" style="margin:6px 0 0">نستخدمه لمطابقة تحويلك والموافقة عليه بسرعة.</p>

        <div class="tstep">ملاحظة (اختياري)</div>
        <textarea id="noteInput" name="note" rows="2" maxlength="300" placeholder="أي تفاصيل إضافية"></textarea>

        <div class="tstep">صورة التحويل</div>
        <label class="filebox" id="filebox">
          <input type="file" id="tproof" accept="image/*" required>
          <span id="filelabel">ارفع صورة التحويل — إجباري</span>
        </label>
        <input type="hidden" name="proof" id="tproofdata">
        <img id="tprev" class="tprev" alt="صورة التحويل" hidden>

        <button class="btn btn-primary btn-send" type="submit" id="tsubmit">إرسال طلب الشحن</button>
        <p class="small muted" style="margin:10px 0 0">الرصيد بيزيد بعد مراجعة الإيصال.</p>
      </form>
    </div>
  </div>

  <script>
  (function () {
    var modal = document.getElementById('tmodal');
    var openBtn = document.getElementById('openTopup');
    var closeBtn = document.getElementById('tclose');
    var form = document.getElementById('tform');
    if (!modal || !form) return;
    function open() { modal.classList.add('on'); modal.setAttribute('aria-hidden', 'false'); }
    function close() { modal.classList.remove('on'); modal.setAttribute('aria-hidden', 'true'); }
    var copyBtn = document.getElementById('copyWallet');
    if (copyBtn) {
      copyBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var val = copyBtn.getAttribute('data-copy') || '';
        var lbl = document.getElementById('copyLabel') || copyBtn;
        var done = function () {
          lbl.textContent = 'اتنسخ ✓';
          copyBtn.classList.add('on');
          setTimeout(function () { lbl.textContent = 'نسخ'; copyBtn.classList.remove('on'); }, 1600);
        };
        var fallback = function () {
          var t = document.createElement('textarea');
          t.value = val;
          t.setAttribute('readonly', '');
          t.style.position = 'fixed';
          t.style.opacity = '0';
          document.body.appendChild(t);
          t.select();
          try { document.execCommand('copy'); done(); } catch (err) {}
          document.body.removeChild(t);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).then(done).catch(fallback);
        } else {
          fallback();
        }
      });
    }
    if (openBtn) openBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

    var MIN_EGP = ${TOPUP_MIN_EGP}, MAX_EGP = ${TOPUP_MAX_EGP};
    var amt = document.getElementById('amtInput');
    var btns = form.querySelectorAll('.amt');
    for (var i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener('click', function () {
          for (var j = 0; j < btns.length; j++) btns[j].classList.remove('on');
          b.classList.add('on');
          amt.value = b.getAttribute('data-amt');
        });
      })(btns[i]);
    }

    var file = document.getElementById('tproof');
    var hidden = document.getElementById('tproofdata');
    var box = document.getElementById('filebox');
    var label = document.getElementById('filelabel');
    var prev = document.getElementById('tprev');
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        hidden.value = reader.result;
        prev.src = reader.result;
        prev.hidden = false;
        box.classList.add('has');
        label.textContent = 'تم اختيار الصورة: ' + f.name;
      };
      reader.readAsDataURL(f);
    });

    form.addEventListener('submit', function (e) {
      if (!hidden.value) {
        e.preventDefault();
        box.style.borderColor = '#E5484D';
        label.textContent = 'صورة التحويل إجبارية — اختار صورة الأول';
        return;
      }
      var rawAmt = String(amt.value || '').replace(/,/g, '').trim();
      var num = Number(rawAmt);
      var minV = MIN_EGP, maxV = MAX_EGP;
      if (!rawAmt || !isFinite(num) || num < minV || num > maxV) {
        e.preventDefault();
        amt.style.borderColor = '#E5484D';
        amt.focus();
        return;
      }
    });
  })();
  </script>`;
  return shell({ title: "الرصيد والشحن", user, active: "billing", body });
}


export function topupTransferPage({ user, req, payInfo = {}, flash = "" }) {
  const code = req.code || req.id.slice(-6);
  const amount = `${fmtEgpRaw(req.amount_egp)} ج.م`;
  const methodName = methodLabel(req.method) || "تحويل";
  const hasProof = Boolean(req.proof_at);

  const copyRow = (label, value) =>
    value
      ? `<div class="copyrow"><span class="small muted">${label}</span>
          <code dir="ltr">${escapeHtml(String(value))}</code>
          <button class="copybtn" type="button" data-copy="${escapeHtml(String(value))}">نسخ</button></div>`
      : "";

  const walletBlock =
    req.method === "wallet"
      ? `<div class="paybox">
          ${copyRow("رقم المحفظة", payInfo.pay_wallet_number)}
          ${copyRow("اسم صاحب المحفظة", payInfo.pay_wallet_name)}
        </div>`
      : req.method === "instapay"
        ? `<div class="paybox">${copyRow("عنوان انستاباي", payInfo.pay_instapay)}</div>`
        : `<div class="paybox">
            ${copyRow("اسم البنك", payInfo.pay_bank_name)}
            ${copyRow("رقم الحساب / IBAN", payInfo.pay_bank_account)}
            ${copyRow("اسم صاحب الحساب", payInfo.pay_bank_holder)}
          </div>`;

  const noPayInfo =
    payInfo.pay_wallet_number || payInfo.pay_instapay || payInfo.pay_bank_account
      ? ""
      : `<div class="noticebox">بيانات التحويل هتظهر قريبًا. طلبك متسجل بالكود <b class="mono" dir="ltr">${escapeHtml(
          code
        )}</b> — أول ما البيانات تتحدد هتظهر في الصفحة دي، وهنبلّغك.</div>`;

  const proofBlock = hasProof
    ? `<div class="proofdone">✓ الإيصال وصل ${whenText(req.proof_at)} — الطلب جاري المراجعة.</div>
       <form method="post" action="/billing/topup/${encodeURIComponent(req.id)}/proof" id="proofForm" style="margin-top:10px">
         <input type="hidden" name="proof" id="proofData">
         <label class="btn btn-sm" style="cursor:pointer">ارفع صورة تانية بدل دي<input type="file" id="proofFile" accept="image/*" style="display:none"></label>
         <button class="btn btn-primary btn-sm" type="submit" id="proofSend" style="display:none">إرسال الصورة</button>
       </form>`
    : `<form method="post" action="/billing/topup/${encodeURIComponent(req.id)}/proof" id="proofForm">
        <input type="hidden" name="proof" id="proofData">
        <label class="proofdrop" for="proofFile">
          <span>ارفع صورة التحويل</span>
          <small>صورة من تطبيق المحفظة أو البنك — JPG أو PNG</small>
          <input type="file" id="proofFile" accept="image/*" style="display:none">
        </label>
        <div id="proofPreview" class="proofprev" style="display:none"></div>
        <button class="btn btn-primary" type="submit" id="proofSend" style="display:none;margin-top:10px">إرسال الإيصال</button>
      </form>`;

  // طلب ملغي أو مرفوض: مفيش تعليمات دفع ولا رفع إيصال — الصفحة بتقول الحقيقة وتقترح طلب جديد.
  if (req.status !== "pending" && req.status !== "review") {
    const isCancelled = req.status === "cancelled" || req.status === "canceled";
    const title = isCancelled ? "الطلب ده ملغي" : req.status === "rejected" ? "الطلب ده اترفض" : "الطلب مش مفتوح";
    const line = isCancelled
      ? "طلب الشحن ده اتلغى، فمش مطلوب منك تحوّل أي مبلغ ولا ترفع أي إيصال. لو لسه عايز تشحن، اعمل طلب جديد."
      : req.status === "rejected"
        ? `طلب الشحن ده اترفض${req.reject_reason ? ": " + req.reject_reason : "."} مفيش مبلغ مطلوب منك.`
        : "الطلب ده اتقفل. لو عايز تشحن، اعمل طلب جديد.";
    return shell({
      title,
      user,
      body: `${BILLING_CSS}
  ${flash}
  <div class="sec-title"><h1 style="margin:0">${escapeHtml(title)}</h1>${topupBadge(req.status)}</div>
  <div class="card">
    <div class="openrow">
      <div><span class="small muted">المبلغ</span><b>${amount}</b></div>
      <div><span class="small muted">كود الطلب</span><b class="mono" dir="ltr">${escapeHtml(code)}</b></div>
      <div><span class="small muted">طريقة الدفع</span><b class="small">${escapeHtml(methodName)}</b></div>
      <div><span class="small muted">الحالة</span>${topupBadge(req.status)}</div>
    </div>
    <p class="small" style="margin:14px 0 0">${escapeHtml(line)}</p>
    <div class="actions" style="margin-top:14px;gap:8px;flex-wrap:wrap">
      <a class="btn btn-primary btn-sm" href="/billing">اطلب شحن جديد</a>
      <a class="btn btn-sm" href="/usage">الاستخدام</a>
    </div>
  </div>`,
    });
  }

  const body = `
  ${BILLING_CSS}
  ${flash}
  <div class="sec-title"><h1 style="margin:0">تحويل مبلغ الشحن</h1><span class="muted small">خطوة أخيرة</span></div>

  <div class="card">
    <div class="okhead">✓ تم تسجيل طلب الشحن</div>
    <div class="openrow" style="margin-top:12px">
      <div><span class="small muted">المبلغ</span><b>${amount}</b></div>
      <div><span class="small muted">كود الطلب</span><b class="mono" dir="ltr">${escapeHtml(code)}</b></div>
      <div><span class="small muted">طريقة الدفع</span><b class="small">${escapeHtml(methodName)}</b></div>
      <div><span class="small muted">الحالة</span>${topupBadge(req.status)}</div>
    </div>
    <p class="small muted" style="margin:12px 0 0">اكتب الكود <b class="mono" dir="ltr">${escapeHtml(code)}</b> في ملاحظات التحويل عشان نلاقي طلبك بسرعة.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>١. حوّل المبلغ</h2><span class="small muted">${escapeHtml(methodName)}</span></div>
    ${noPayInfo}
    ${walletBlock}
    ${payInfo.pay_notes ? `<p class="small muted" style="margin-top:10px">${escapeHtml(payInfo.pay_notes)}</p>` : ""}
    ${copyRow("المبلغ المطلوب", String(req.amount_egp))}
  </div>

  <div class="card">
    <div class="sec-title"><h2>٢. ارفع صورة التحويل</h2><span class="small muted">${hasProof ? "وصل بالفعل" : "خطوة أخيرة"}</span></div>
    ${proofBlock}
  </div>

  <div class="card">
    <h2>الخطوات</h2>
    <ol class="list-reset small muted" style="list-style:decimal;padding-inline-start:20px">
      <li>حوّل ${amount} على ${escapeHtml(methodName)} بالبيانات اللي فوق.</li>
      <li>اكتب كود الطلب <b class="mono" dir="ltr">${escapeHtml(code)}</b> في الملاحظات أو في وصف التحويل.</li>
      <li>صوّر الإيصال وارفعه من الصفحة دي.</li>
      <li>الطلب بيتراجع، والرصيد بيتضاف — الحالة هتتغير هنا وفي صفحة الشحن.</li>
    </ol>
    <div class="actions" style="margin-top:12px;gap:8px;flex-wrap:wrap">
      <a class="btn btn-sm" href="/billing">رجوع للرصيد</a>
    </div>
  </div>

  <script>
    (function(){
      var copyBtns = document.querySelectorAll('[data-copy]');
      for (var i=0;i<copyBtns.length;i++) {
        (function(b){
          b.addEventListener('click', function(){
            var v = b.getAttribute('data-copy');
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v);
              else { var t=document.createElement('textarea'); t.value=v; document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); }
              var old = b.textContent; b.textContent = 'اتنسخ ✓'; setTimeout(function(){ b.textContent = old; }, 1400);
            } catch(e) {}
          });
        })(copyBtns[i]);
      }
      var file = document.getElementById('proofFile');
      var data = document.getElementById('proofData');
      var send = document.getElementById('proofSend');
      var prev = document.getElementById('proofPreview');
      if (!file) return;
      file.addEventListener('change', function(){
        var f = file.files && file.files[0];
        if (!f) return;
        var img = new Image();
        var url = URL.createObjectURL(f);
        img.onload = function(){
          var max = 1000;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/jpeg', 0.72);
          data.value = out;
          if (prev) { prev.style.display = 'block'; prev.innerHTML = '<img src="' + out + '" alt="إيصال التحويل">'; }
          if (send) send.style.display = 'inline-flex';
          URL.revokeObjectURL(url);
        };
        img.src = url;
      });
    })();
  </script>`;
  return shell({ title: "تحويل مبلغ الشحن", user, active: "billing", body });
}

// ---------- الدعم والمساعدة ----------

const HELP_STYLE = `<style>
  .lead-sm{font-size:15.5px;color:#A9B3C3;max-width:640px}
  .faq{border:1px solid var(--line);border-radius:11px;background:rgba(255,255,255,.02);padding:0 13px;margin-bottom:9px}
  .faq summary{cursor:pointer;padding:11px 0;font-weight:700;font-size:14px;list-style:none;display:flex;gap:8px;align-items:flex-start}
  .faq summary::-webkit-details-marker{display:none}
  .faq summary:before{content:"+";color:var(--accent);font-weight:800;flex:0 0 11px}
  .faq[open] summary:before{content:"–"}
  .faq-a{padding:0 19px 11px 0;color:var(--muted);font-size:13.5px}
  .faq-a p{margin:0 0 7px}
  .mail-box{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .mail-box code{flex:1 1 230px;background:#06080C;border:1px solid var(--line);border-radius:9px;padding:11px 13px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14.5px;direction:ltr;text-align:left}
  .art-list a{display:block;padding:12px 0;border-bottom:1px solid rgba(255,255,255,.045);color:var(--text)}
  .art-list a:last-child{border-bottom:none}
  .art-list a:hover{color:var(--accent)}
  .art-list .t{font-weight:700;font-size:14.5px;display:block}
  .art-list .s{color:var(--muted);font-size:13.5px}
  .steps{margin:0;padding-inline-start:19px;color:var(--muted);font-size:13.5px}
  .steps li{margin-bottom:8px}
  .steps li strong{color:var(--text)}
  .errtable td:first-child{font-variant-numeric:tabular-nums;direction:ltr;text-align:left;white-space:nowrap}
  .errtable code{font-size:12.5px;color:#C7D2E0;direction:ltr;display:inline-block}
  .note{border-inline-start:3px solid var(--accent-line);padding:2px 0 2px 11px;margin:10px 0 0;color:var(--muted);font-size:13px}
  #support-preview{display:none;margin-top:9px;font-family:ui-monospace,monospace;font-size:12px}
</style>`;

const ISSUE_KINDS = [
  "سؤال قبل الاشتراك",
  "مشكلة في المفتاح أو الدخول",
  "مشكلة في الرصيد أو الحد اليومي",
  "خطأ في الطلب",
  "حاجة تانية",
];

export function supportPage({ user = null, flash = "" } = {}) {
  const userEmail = "";
  const emailHref = escapeHtml(mailtoUrl(SUPPORT_SUBJECT, userEmail ? `\n\nالحساب: ${userEmail}` : ""));
  const faq = FAQ.map(
    (f) => `<details class="faq">
      <summary>${escapeHtml(f.q)}</summary>
      <div class="faq-a"><p>${escapeHtml(f.a)}</p>${f.href ? `<a class="small" href="${escapeHtml(f.href)}">التفاصيل</a>` : ""}</div>
    </details>`
  ).join("");
  const errRows = ERRORS.map(
    (e) => `<tr>
      <td>${escapeHtml(e.status)}</td>
      <td><code>${escapeHtml(e.code)}</code></td>
      <td>${escapeHtml(e.meaning)}</td>
      <td class="small muted">${escapeHtml(e.fix)}</td>
    </tr>`
  ).join("");
  const kinds = ISSUE_KINDS.map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join("");

  const body = `
  ${HELP_STYLE}
  ${flash}
  <h1>الدعم</h1>
  <p class="lead-sm">لو حاجة مش شغالة، أو عندك سؤال قبل ما تبدأ، ابعت لنا على بريد الدعم. كل رسالة بتوصلنا بتتقري، والرد بيروح على نفس البريد اللي بتبعت منه.</p>

  <div class="card" id="contact" style="margin-top:16px">
    <h2>البريد</h2>
    <div class="mail-box">
      <code>${escapeHtml(SUPPORT_EMAIL)}</code>
      <button class="btn btn-sm copy" type="button" data-copy="${escapeHtml(SUPPORT_EMAIL)}">نسخ</button>
      <a class="btn btn-sm btn-primary" href="${emailHref}">تواصل الآن</a>
    </div>
    <p class="small muted" style="margin-top:10px">ابعت من البريد المسجّل عندنا لو عندك حساب، عشان نعرف حسابك على طول. ومتبعتش المفتاح نفسه في أي رسالة — اسم المفتاح بس يكفي.</p>
  </div>

  <div class="card">
    <h2>الأسئلة الشائعة</h2>
    ${faq}
  </div>

  <div class="card" id="errors">
    <h2>أكواد الأخطاء</h2>
    <p class="small muted">الأخطاء بترجع بنفس الشكل: <span class="mono">{"error": {"message": "...", "type": "...", "code": "..."}}</span> — الـ <span class="mono">code</span> هو اللي يهمك.</p>
    <div style="overflow-x:auto"><table class="errtable">
      <thead><tr><th class="num">الكود</th><th>code</th><th>المعنى</th><th>الحل</th></tr></thead>
      <tbody>${errRows}</tbody>
    </table></div>
  </div>

  <div class="card" id="report">
    <h2>أرسل مشكلة</h2>
    <p class="small muted">اكتب التفاصيل هنا، والزرار هيجهّز رسالة على ${escapeHtml(SUPPORT_EMAIL)} فيها كل اللي كتبته، ويفتح تطبيق البريد عندك عشان تبعتها. مفيش تذاكر ولا نظام داخلي — الرسالة بتروح على بريد الدعم مباشرة.</p>
    <form id="supportForm" method="get" action="${emailHref}">
      <label for="issue-kind">نوع الرسالة</label>
      <select id="issue-kind" name="kind">${kinds}</select>
      <label for="issue-email">بريدك الإلكتروني</label>
      <input id="issue-email" name="email" type="email" value="${escapeHtml(userEmail)}" autocomplete="email" required>
      <div class="row">
        <div>
          <label for="issue-key">اسم المفتاح (اختياري)</label>
          <input id="issue-key" name="key" maxlength="60" placeholder="زي: production">
        </div>
        <div>
          <label for="issue-when">وقت المشكلة (اختياري)</label>
          <input id="issue-when" name="when" maxlength="60" placeholder="النهارده الساعة ٩ بالليل">
        </div>
      </div>
      <label for="issue-details">التفاصيل</label>
      <textarea id="issue-details" name="details" rows="5" maxlength="1500" required placeholder="اكتب اللي حصل، وإيه اللي كنت متوقعه، وكود الخطأ لو ظهر"></textarea>
      <div style="margin-top:14px"><button class="btn btn-primary" type="submit">جهّز الرسالة وافتح البريد</button></div>
      <p class="small muted" style="margin-top:9px">متبعتش المفتاح نفسه في التفاصيل — لو محتاجين نراجع مفتاح، أوقفه الأول من صفحة المفاتيح وابعت اسمه.</p>
    </form>
    <div id="support-fallback" style="display:none;margin-top:12px">
      <p class="small muted">لو تطبيق البريد مفتحش، اضغط الزرار ده أو انسخ النص وابعته بنفسك على <span class="mono">${escapeHtml(SUPPORT_EMAIL)}</span>.</p>
      <div class="row" style="margin-bottom:6px">
        <a class="btn btn-sm btn-primary" id="support-mailto" href="${emailHref}">افتح تطبيق البريد</a>
        <button class="btn btn-sm copy" type="button" id="support-copy" data-copy="">نسخ نص الرسالة</button>
      </div>
      <textarea id="support-preview" rows="7" readonly></textarea>
    </div>
    <noscript><p class="small muted">الزرار محتاج JavaScript. ابعت على ${escapeHtml(SUPPORT_EMAIL)} من بريدك واكتب التفاصيل بنفسك.</p></noscript>
  </div>

  <div class="card">
    <h2>شرح أطول</h2>
    <div class="art-list">
      ${ARTICLES.map(
        (a) => `<a href="/help/${escapeHtml(a.slug)}"><span class="t">${escapeHtml(a.title)}</span><span class="s">${escapeHtml(a.summary)}</span></a>`
      ).join("")}
    </div>
  </div>

  <script>
  (function () {
    var form = document.getElementById('supportForm');
    if (!form) return;
    var box = document.getElementById('support-fallback');
    var link = document.getElementById('support-mailto');
    var copyBtn = document.getElementById('support-copy');
    var preview = document.getElementById('support-preview');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      function v(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
      var kind = v('issue-kind') || 'رسالة دعم';
      var lines = ['النوع: ' + kind];
      if (v('issue-email')) lines.push('البريد: ' + v('issue-email'));
      if (v('issue-key')) lines.push('اسم المفتاح: ' + v('issue-key'));
      if (v('issue-when')) lines.push('وقت المشكلة: ' + v('issue-when'));
      lines.push('');
      lines.push('التفاصيل:');
      lines.push(v('issue-details'));
      var text = lines.join('\\n');
      var href = 'mailto:${SUPPORT_EMAIL}?subject=' + encodeURIComponent('[Suly AI] ' + kind) + '&body=' + encodeURIComponent(text);
      link.setAttribute('href', href);
      copyBtn.setAttribute('data-copy', text);
      preview.value = text;
      preview.style.display = 'block';
      box.style.display = 'block';
      window.location.href = href;
    });
  })();
  </script>`;
  return shell({ title: "الدعم والأسئلة الشائعة", user, active: "support", body, path: "/support" });
}

export function helpIndexPage({ user = null } = {}) {
  const body = `
  ${HELP_STYLE}
  <h1>المساعدة</h1>
  <p class="lead-sm">شرح قصير من داخل البوابة نفسها: المفتاح، اختيار الموديل، والرصيد والحدود. مش لاقي اللي بتدور عليه؟ صفحة <a href="/support">الدعم</a> فيها الأسئلة الشائعة وطريقة التواصل.</p>
  <div class="card" style="margin-top:16px">
    <h2>المقالات</h2>
    <div class="art-list">
      ${ARTICLES.map(
        (a) => `<a href="/help/${escapeHtml(a.slug)}"><span class="t">${escapeHtml(a.title)}</span><span class="s">${escapeHtml(a.summary)}</span></a>`
      ).join("")}
    </div>
  </div>
  <div class="card">
    <div class="sec-title"><h2>محتاج تكلم حد؟</h2><a class="btn btn-sm btn-primary" href="/support">صفحة الدعم</a></div>
    <p class="small muted">بريد الدعم: <span class="mono">${escapeHtml(SUPPORT_EMAIL)}</span></p>
  </div>`;
  return shell({ title: "المساعدة", user, active: "help", body, path: "/help" });
}

function articleFooter(currentSlug) {
  const others = ARTICLES.filter((a) => a.slug !== currentSlug);
  return `
  <div class="card">
    <h2>اقرأ كمان</h2>
    <div class="art-list">
      ${others.map((a) => `<a href="/help/${escapeHtml(a.slug)}"><span class="t">${escapeHtml(a.title)}</span><span class="s">${escapeHtml(a.summary)}</span></a>`).join("")}
    </div>
  </div>
  <div class="card">
    <div class="sec-title"><h2>لسه عندك سؤال؟</h2><a class="btn btn-sm btn-primary" href="/support">الدعم</a></div>
    <p class="small muted">ابعت على <span class="mono">${escapeHtml(SUPPORT_EMAIL)}</span> من بريدك المسجّل، أو استخدم فورم «أرسل مشكلة» في صفحة الدعم.</p>
  </div>`;
}

function apiKeyArticle({ baseUrl, models = [] }) {
  const modelName = models[0]?.name || "suly-onyx";
  const curl = `curl ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelName}",
    "messages": [
      {"role": "user", "content": "اكتب جملة ترحيب قصيرة"}
    ]
  }'`;
  const js = `const res = await fetch("${baseUrl}/v1/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": "Bearer sk-suly-YOUR_KEY",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "${modelName}",
    messages: [{ role: "user", content: "اكتب جملة ترحيب قصيرة" }],
  }),
});
const data = await res.json();
console.log(data.choices[0].message.content);`;
  return `
  <p class="lead-sm">المفتاح هو اللي بيعرّف البوابة بحسابك. المقال ده من إنشاء المفتاح لحد أول طلب ناجح، وأشهر حاجة بتعمل 401.</p>

  <div class="card" style="margin-top:16px">
    <h2>المفتاح إيه</h2>
    <p>المفتاح نص طويل بيبدأ بـ <span class="mono">sk-suly-</span>. كل مفتاح مستقل عن التاني: تقدر تعمل مفتاح لكل أداة أو جهاز (مثلاً <span class="mono">production</span> و<span class="mono">test</span>)، وتوقف أي واحد منهم من غير ما تأثر على الباقي.</p>
    <p class="small muted">إحنا بنخزّن بصمة المفتاح (SHA-256) مش المفتاح نفسه. عشان كده المفتاح الكامل بيظهر مرة واحدة وقت الإنشاء، ومفيش طريقة نعرضه بيها تاني.</p>
  </div>

  <div class="card">
    <h2>١. اعمل مفتاح</h2>
    <ol class="steps">
      <li>ادخل بحسابك، وافتح صفحة <a href="/keys">المفاتيح</a>.</li>
      <li>اكتب اسم للمفتاح في الخانة (مثلاً <span class="mono">لابتوبي</span>) واضغط <strong>إنشاء مفتاح جديد</strong>.</li>
      <li>انسخ المفتاح اللي هيظهر فورًا. لو قفلت الصفحة من غير ما تنسخه، المفتاح مش هيتعرض تاني — اعمل واحد جديد.</li>
    </ol>
    <p class="note">كل مفتاح ليه «آخر استخدام» في صفحة المفاتيح. لو شفت مفتاح مستخدم ومش انت اللي بتستخدمه، أوقفه على طول.</p>
  </div>

  <div class="card">
    <h2>٢. حطه في الطلب</h2>
    <p>المفتاح بيتحط في هيدر <span class="mono">Authorization</span> بعد كلمة <span class="mono">Bearer</span> ومسافة واحدة:</p>
    ${codeBlock("Authorization: Bearer sk-suly-YOUR_KEY")}
    <p class="small muted" style="margin-top:9px">العنوان الأساسي: <span class="mono">${escapeHtml(baseUrl)}/v1</span> — ومسار الشات: <span class="mono">/v1/chat/completions</span></p>
  </div>

  <div class="card"><h2>٣. أول طلب بـ curl</h2>${codeBlock(curl)}</div>
  <div class="card"><h2>نفس الطلب بـ JavaScript</h2>${codeBlock(js)}</div>

  <div class="card">
    <h2>حاجات بتعمل 401</h2>
    <ul class="steps">
      <li>نسيت الهيدر خالص، أو كتبت المفتاح من غير كلمة <span class="mono">Bearer</span>.</li>
      <li>مسافة زيادة بعد <span class="mono">Bearer</span> أو في آخر المفتاح، أو المفتاح اتقص وقت النسخ.</li>
      <li>بتستخدم مفتاح أوقفته من صفحة المفاتيح.</li>
      <li>بتستخدم مفتاح حساب تاني (مثلاً مفتاح حسابك الشخصي في مشروع لعميل).</li>
    </ul>
    <p class="small muted">الـ 401 بيرجع معاه <span class="mono">code</span> بيقول المشكلة بالظبط: <span class="mono">missing_api_key</span> أو <span class="mono">invalid_api_key</span> أو <span class="mono">api_key_disabled</span>.</p>
  </div>

  <div class="card">
    <h2>لو المفتاح ضاع أو اتسرّب</h2>
    <p>اعمل مفتاح جديد من صفحة المفاتيح، وبعد ما تتأكد إن كل حاجة شغالة بيه، أوقف القديم. إيقاف مفتاح بيمنع أي طلب بيستخدمه على طول.</p>
    <p class="small muted">متبعتش مفتاحك في رسالة دعم ولا في شات. لو محتاجين نراجع مشكلة مفتاح، ابعت اسمه بس.</p>
  </div>

  ${articleFooter("api-key")}`;
}

function modelLevelsArticle({ models = [] }) {
  const price = (v) => (Number.isFinite(v) ? v.toFixed(2) + " ج.م" : '<span class="badge warn">غير محدد</span>');
  const rows = models
    .map(
      (m) => `<tr>
        <td class="mono">${escapeHtml(m.name)}</td>
        <td>${escapeHtml(m.label)}</td>
        <td class="small muted">${escapeHtml(m.description || "")}</td>
        <td class="num">${price(m.price_in_egp)}</td>
        <td class="num">${price(m.price_out_egp)}</td>
      </tr>`
    )
    .join("");
  const cheapest = models[0];
  const strongest = models.length > 1 ? models[models.length - 1] : null;
  return `
  <p class="lead-sm">عندنا أكتر من مستوى للموديل تحت أسماء ثابتة. المقال ده بيقول كل مستوى مناسب لإيه، وإزاي تختار من غير ما تجرّب عشوائي.</p>

  <div class="card" style="margin-top:16px">
    <h2>المستويات المتاحة</h2>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الاسم في الطلب</th><th>المستوى</th><th>مناسب لإيه</th><th class="num">داخلة / مليون</th><th class="num">خارجة / مليون</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="small muted" style="margin-top:9px">الأسماء دي هي اللي بتكتبها في حقل <span class="mono">model</span>. أي اسم تاني بيرجع 404 بكود <span class="mono">model_not_found</span>، والموديل اللي سعره لسه مش متحدد بيرجع 503 بكود <span class="mono">model_unpriced</span>. القائمة بتتحدّث في صفحة <a href="/models">الموديلات</a>.</p>
  </div>

  <div class="card">
    <h2>إزاي تختار</h2>
    <ol class="steps">
      <li><strong>ابدأ بالأرخص.</strong> ${cheapest ? `<span class="mono">${escapeHtml(cheapest.name)}</span> هو الأقل سعرًا لكل مليون توكن، ومناسب للشات والتلخيص والردود القصيرة.` : "ابدأ بالمستوى الأقل سعرًا لكل مليون توكن."}</li>
      <li><strong>اطلع للمستوى الأعلى عند الحاجة.</strong> ${strongest ? `<span class="mono">${escapeHtml(strongest.name)}</span> بيفرق في التحليل والكتابة الطويلة والمهام اللي محتاجة ترابط أكبر بين أجزاء الرد.` : "المستوى الأعلى بيفرق في التحليل والكتابة الطويلة."}</li>
      <li><strong>قارن بنفس الطلب.</strong> لو النتيجة من المستوى الأرخص مش كفاية، ابعت نفس الرسائل على المستوى الأعلى وشوف الفرق بيستاهل التكلفة ولا لأ. صفحة <a href="/playground">التجربة</a> بتساعدك تعمل ده من غير كود.</li>
      <li><strong>اخلط بينهم.</strong> مفيش مانع تستخدم المستوى الأرخص للمهام اليومية والأعلى لمهمة واحدة معينة في نفس المشروع.</li>
    </ol>
  </div>

  <div class="card">
    <h2>حاجات تفهمها صح</h2>
    <ul class="steps">
      <li>المستوى الأعلى مش معناه إنه صح في كل حاجة: الطلبات البسيطة زي التصنيف أو الرد القصير بتطلع من المستوى الأرخص بنفس الجودة تقريبًا وبتوفر رصيد.</li>
      <li>التكلفة بتختلف حسب الموديل وعدد التوكنز الداخلة والخارجة. الأسعار بالجنيه المصري لكل مليون توكن، ومكتوبة فوق وفي صفحة <a href="/docs">التوثيق</a>.</li>
      <li>الأسماء اللي بتكتبها ثابتة عندنا. لو إحنا غيّرنا المزوّد من ورا، الكود اللي عندك مش بيتغير. والأسماء القديمة من غير رقم لسه شغالة كاختصار.</li>
      <li>الردود غير متدفقة: الرد بييجي كامل مرة واحدة، وده بيأثر على الإحساس بالسرعة في الردود الطويلة مش على الجودة.</li>
    </ul>
  </div>

  <div class="card">
    <h2>نصيحة عملية</h2>
    <p>خلي الموديل الافتراضي في مشروعك هو المستوى الأرخص، وحدد المستوى الأعلى للمهام اللي بتحددها انت بنفسك (تحليل مستند، كتابة تقرير، مراجعة كود طويل). كده الاستهلاك يبقى متوقع.</p>
  </div>

  ${articleFooter("model-levels")}`;
}

function balanceArticle() {
  return `
  <p class="lead-sm">الرصيد والحدود هما الحاجة اللي بتحدد الطلبات بتعدي ولا لأ. المقال ده بيشرح امتى بيتخصم منك، وإيه اللي يحصل لما توصل الحد.</p>

  <div class="card" style="margin-top:16px">
    <h2>الرصيد بيتخصم إمتى</h2>
    <p>كل طلب بيتبعت برصيد موجب بيكمّل، والتكلفة بتتحسب بعد ما الرد ييجي — على حسب عدد التوكنز الداخلة والخارجة فعليًا وسعر المستوى اللي استخدمته بالجنيه لكل مليون توكن. بعدها الرصيد بيتخصم.</p>
    <p>لو تكلفة الطلب أكبر من الرصيد الباقي، الرصيد بيتصفّر، والطلب اللي بعده بيرجع <strong>402</strong> بكود <span class="mono">insufficient_balance</span>. يعني أقصى تجاوز ممكن هو تكلفة طلب واحد.</p>
  </div>

  <div class="card">
    <h2>الحد اليومي</h2>
    <p>الحد اليومي بيتحسب على اليوم بتوقيت القاهرة، وبيتصفّر مع أول يوم جديد. لما الاستهلاك يوصل الحد، الطلبات بترجع <strong>429</strong> بكود <span class="mono">daily_cap_reached</span> لحد بكرة.</p>
    <p>لو الحد عندك <span class="mono">٠</span> يبقى مفيش حد يومي، والرصيد هو اللي بيوقف الطلبات.</p>
    <p class="note">الحد بيتقاس بالتكلفة مش بعدد الطلبات: عشر طلبات قصيرة ممكن تكلّف أقل من طلب واحد طويل.</p>
  </div>

  <div class="card">
    <h2>تشوف استهلاكك فين</h2>
    <ul class="steps">
      <li><a href="/dashboard">لوحتك</a>: الرصيد، استهلاك النهارده، وآخر الطلبات.</li>
      <li><a href="/usage">صفحة الاستخدام</a>: الاستهلاك حسب الموديل وكل الطلبات بتوقيت القاهرة.</li>
      <li><span class="mono">GET /v1/me</span> بالمفتاح بتاعك: بيرجع <span class="mono">balance_egp</span> و<span class="mono">spent_today_egp</span> و<span class="mono">daily_cap_egp</span> من غير ما تفتح الموقع.</li>
    </ul>
  </div>

  <div class="card">
    <h2>تزويد الرصيد</h2>
    <p>من صفحة <a href="/billing">الرصيد والشحن</a>: تختار باكدج وتضغط «اطلب شحن»، والطلب بيتسجل معلق من غير أي خصم. الطلب بيتراجع، وأول ما يتوافق المبلغ بيضاف لرصيدك.</p>
    <p>عندك طلب معلق واحد في المرة، وتقدر تلغيه قبل ما الطلب يتراجع. لو محتاج مبلغ مش موجود في الباكدجات، كلّم الدعم على <span class="mono">${escapeHtml(SUPPORT_EMAIL)}</span>.</p>
    <p class="small muted">مفيش دفع بالكارت على الموقع ومفيش خطط اشتراك — رصيد بس، والاستهلاك بيتخصم منه طلب بطلب.</p>
  </div>

  <div class="card">
    <h2>الطلب اللي بيفشل بيتحاسب؟</h2>
    <p>لأ. لو الطلب رجع خطأ من مزوّد الموديل (500 أو 502)، بيتسجل في الاستخدام بستاتس الخطأ وبتكلفة صفر، والرصيد ما بيتغيرش.</p>
    <p class="small muted">الطلبات المرفوضة قبل ما توصل للمزوّد (401، 402، 429، 400، 503) مش بتتحاسب أصلًا.</p>
  </div>

  <div class="card">
    <h2>تقلل الاستهلاك إزاي</h2>
    <ul class="steps">
      <li>قصّر السياق: ابعت الرسائل اللي محتاجها بس، مش المحادثة كلها كل مرة.</li>
      <li>استخدم المستوى الأرخص للمهام البسيطة، وخلّي المستوى الأعلى للمهام اللي بتستاهل.</li>
      <li>حدد طول الرد المطلوب في الرسالة نفسها بدل ما تكرر الطلب ويطلع أطول من اللازم.</li>
    </ul>
  </div>

  ${articleFooter("balance-and-limits")}`;
}

export function helpArticlePage({ slug, user = null, models = [], baseUrl = "" }) {
  const meta = articleBySlug(slug);
  if (!meta) return null;
  let content = "";
  if (slug === "api-key") content = apiKeyArticle({ baseUrl, models });
  else if (slug === "model-levels") content = modelLevelsArticle({ models });
  else if (slug === "balance-and-limits") content = balanceArticle();
  const body = `
  ${HELP_STYLE}
  <p class="small" style="margin-bottom:4px"><a href="/help">المساعدة</a> / ${escapeHtml(meta.title)}</p>
  <h1>${escapeHtml(meta.title)}</h1>
  ${content}`;
  return shell({ title: meta.title, user, active: "help", body, path: `/help/${meta.slug}` });
}

// صفحة «دليل الربط والتكامل» — كل اللي محتاجه المستخدم عشان يوصّل مفتاحه بأي أداة.
export const API_BASE_URL = "https://api.suly.cloud/v1";

export function guidePage({ user = null, models = [], flash = "" }) {
  const BASE = API_BASE_URL;
  const allModels = models.filter((m) => m.enabled !== 0).map((m) => m.name);
  const preferred = ["suly-nova-1.0", "suly-onyx-5", "suly-apex-5", "suly-onyx-3.0"];
  const samples = [...preferred.filter((n) => allModels.includes(n)), ...allModels.filter((n) => !preferred.includes(n))].slice(0, 4);
  const M = allModels.includes("suly-onyx-3.0") ? "suly-onyx-3.0" : samples[0] || "suly-onyx-3.0";
  const V = allModels.includes("suly-apex-5") ? "suly-apex-5" : M;

  const py = `from openai import OpenAI

client = OpenAI(
    base_url="${BASE}",
    api_key="sk-suly-xxxxxxxx",
)

resp = client.chat.completions.create(
    model="${M}",
    messages=[{"role": "user", "content": "اكتب جملة ترحيب قصيرة"}],
)

print(resp.choices[0].message.content)`;

  const node = `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${BASE}",
  apiKey: "sk-suly-xxxxxxxx",
});

const resp = await client.chat.completions.create({
  model: "${M}",
  messages: [{ role: "user", content: "اكتب جملة ترحيب قصيرة" }],
});

console.log(resp.choices[0].message.content);`;

  const toolsCode = `curl ${BASE}/chat/completions \\
  -H "Authorization: Bearer sk-suly-xxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${M}",
    "messages": [{"role": "user", "content": "إيه الطقس في القاهرة؟"}],
    "tools": [{
      "type": "function",
      "function": {
        "name": "get_weather",
        "description": "يرجّع حالة الطقس لمدينة",
        "parameters": {
          "type": "object",
          "properties": { "city": { "type": "string" } },
          "required": ["city"]
        }
      }
    }]
  }'`;

  const visionCode = `curl ${BASE}/chat/completions \\
  -H "Authorization: Bearer sk-suly-xxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${V}",
    "messages": [{
      "role": "user",
      "content": [
        { "type": "text", "text": "وصف الصورة دي بالتفصيل" },
        { "type": "image_url", "image_url": { "url": "https://example.com/photo.jpg" } }
      ]
    }]
  }'`;

  const toolTabs = [
    {
      key: "cursor",
      label: "Cursor",
      steps: [
        'افتح <b>Settings</b> ← <b>Models</b>.',
        'في خانة <b>OpenAI API Key</b> حط مفتاحك اللي بدأ بـ <code dir="ltr">sk-suly-</code>.',
        'فعّل <b>Override OpenAI Base URL</b> وحط <code dir="ltr">' + BASE + "</code>.",
        'اضغط <b>Add model</b> واكتب اسم الموديل، مثال <code dir="ltr">' + M + "</code>.",
        "افتح محادثة جديدة واسأل سؤال بسيط للتأكد إن الرد راجع من عندنا.",
      ],
    },
    {
      key: "cline",
      label: "Cline",
      steps: [
        'من إعدادات الإضافة اختار <b>API Provider</b> = <b>OpenAI Compatible</b>.',
        'حط <b>Base URL</b> = <code dir="ltr">' + BASE + "</code>.",
        'حط <b>API Key</b> = مفتاحك.',
        'حط <b>Model ID</b> = <code dir="ltr">' + M + "</code> (أو أي موديل تاني من صفحة الموديلات).",
        "جرّب مهمة صغيرة (ملف واحد) الأول قبل ما تشغّله على مشروع كامل.",
      ],
    },
    {
      key: "aider",
      label: "Aider",
      steps: [
        "نزّل aider وحدّثه لآخر نسخة.",
        'شغّله بالأمر: <code dir="ltr">aider --openai-api-base ' + BASE + " --openai-api-key sk-suly-xxxxxxxx --model " + M + "</code>.",
        'أو حط <code dir="ltr">OPENAI_API_BASE</code> و<code dir="ltr">OPENAI_API_KEY</code> في متغيرات البيئة وبعدها شغّل aider عادي.',
        'أي موديل من عندنا بيتحط في <code dir="ltr">--model</code> بنفس الاسم اللي في صفحة الموديلات.',
      ],
    },
    {
      key: "codex",
      label: "Codex CLI",
      steps: [
        'حط متغيرات البيئة: <code dir="ltr">OPENAI_BASE_URL=' + BASE + "</code> و<code dir=\"ltr\">OPENAI_API_KEY=sk-suly-xxxxxxxx</code>.",
        'شغّله بالأمر: <code dir="ltr">codex --model ' + M + "</code>.",
        "لو نسختك بتقرا الإعدادات من ملف، حط نفس القيم (base URL + المفتاح + اسم الموديل) في الملف.",
        "لو ظهر خطأ في الموديل، تأكد إن الاسم مكتوب بالظبط زي صفحة الموديلات.",
      ],
    },
    {
      key: "windsurf",
      label: "Windsurf",
      steps: [
        'افتح <b>Settings</b> ← <b>Models</b> (أو Cascade).',
        'اختار مزوّد من نوع <b>OpenAI-compatible</b>.',
        'حط <b>Base URL</b> = <code dir="ltr">' + BASE + "</code> والمفتاح في خانة الـ API Key.",
        'أضف الموديل باسمه من عندنا، مثال <code dir="ltr">' + M + "</code>، واختاره كـ default.",
        "لو الأداة عندها خيار «تحقق» جرّبه، وبعدها ابعت أول رسالة.",
      ],
    },
  ];

  const toolTabsHtml = toolTabs
    .map(
      (t, i) => `<button class="gtab${i === 0 ? " on" : ""}" type="button" data-tab="${t.key}">${escapeHtml(t.label)}</button>`
    )
    .join("");
  const toolPanesHtml = toolTabs
    .map(
      (t, i) => `<div class="gpane${i === 0 ? " on" : ""}" data-pane="${t.key}">
        <ol class="gsteps">${t.steps.map((x) => `<li>${x}</li>`).join("")}</ol>
      </div>`
    )
    .join("");

  const faq = [
    ["هل هو متوافق مع OpenAI؟", `أيوه. نفس المسارات (<code dir="ltr">/v1/chat/completions</code> و<code dir="ltr">/v1/models</code>) ونفس شكل الطلب والرد، فالمكتبات الرسمية بتشتغل من غير أي تعديل غير الـ base URL والمفتاح.`],
    ["إزاي أغيّر الموديل؟", `غيّر قيمة <code dir="ltr">model</code> في الطلب لاسم موديل تاني من صفحة الموديلات — نفس المفتاح بيشتغل مع كل الموديلات.`],
    ["إيه أسماء الموديلات المتاحة؟", "أسماء ثابتة بنستخدمها إحنا، وكلها متاحة من <code dir=\"ltr\">/v1/models</code>: " + (samples.join("، ") || "suly-onyx-5") + "."],
  ];

  const body = `
  <style>
  .guide{max-width:880px;margin:0 auto}
  .guide .ghero{background:linear-gradient(160deg,var(--accent-soft),transparent 72%);border:1px solid var(--line);
    border-radius:20px;padding:26px 24px;margin-bottom:16px}
  .guide .gpill{display:inline-block;font-size:12.5px;font-weight:700;color:var(--accent);background:var(--panel);
    border:1px solid var(--accent-line);border-radius:999px;padding:4px 11px;margin-bottom:12px}
  .guide .ghero h1{margin:0 0 8px;font-size:29px;line-height:1.25}
  .guide .glead{margin:0;color:var(--muted);font-size:14.5px;line-height:1.85;max-width:660px}
  .guide .gcta{display:flex;gap:9px;flex-wrap:wrap;margin-top:18px}
  .guide .gtoc{display:flex;gap:7px;flex-wrap:wrap;margin:0 0 18px}
  .guide .gtoc a{font-size:12px;color:var(--muted);text-decoration:none;border:1px solid var(--line);
    background:var(--panel);border-radius:999px;padding:5px 11px}
  .guide .gtoc a:hover{color:var(--accent);border-color:var(--accent-line);background:var(--accent-soft)}
  .guide .gcard{display:flex;gap:14px;background:var(--panel);border:1px solid var(--line);border-radius:16px;
    padding:16px 18px;margin-bottom:12px;scroll-margin-top:14px}
  .guide .gnum{width:34px;height:34px;flex:0 0 34px;border-radius:11px;display:grid;place-items:center;
    background:var(--accent-soft);color:var(--accent);font-weight:800;font-size:15px}
  .guide .gbody{min-width:0;flex:1 1 auto}
  .guide .gbody h2{margin:0 0 6px;font-size:17px}
  .guide .gbody p{margin:0;color:var(--muted);font-size:13.5px;line-height:1.85}
  .guide .gbody p + p{margin-top:7px}
  .guide .gurl{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:11px;background:var(--bg2);
    border:1px solid var(--line2);border-radius:12px;padding:9px 11px}
  .guide .gurl code{flex:1 1 200px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13.5px;
    direction:ltr;unicode-bidi:isolate;overflow-wrap:anywhere;font-weight:600;color:var(--text)}
  .guide .gsec{margin:24px 0 10px;font-size:18px;font-weight:800}
  .guide .gfields{width:100%;border-collapse:collapse;margin-top:8px}
  .guide .gfields th,.guide .gfields td{text-align:start;padding:9px 10px;border-top:1px solid var(--line);font-size:13px}
  .guide .gfields th{font-size:12px;color:var(--muted);font-weight:600;border-top:0}
  .guide .gfields code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13.5px;direction:ltr;
    unicode-bidi:isolate;color:var(--text)}
  .guide ol.gsteps{margin:6px 0 0;padding-inline-start:20px;color:var(--muted);font-size:13.5px;line-height:2}
  .guide ol.gsteps b{color:var(--text)}
  .guide ol.gsteps code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:var(--text);
    background:var(--bg2);border:1px solid var(--line2);border-radius:6px;padding:1px 5px;overflow-wrap:anywhere}
  .guide .gmodel{display:inline-block;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;
    background:var(--bg2);border:1px solid var(--line2);border-radius:8px;padding:4px 9px;margin:0 6px 6px 0;color:var(--text)}
  .guide .gtabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 4px}
  .guide .gtab{font:inherit;font-size:13.5px;font-weight:700;color:var(--muted);background:var(--bg2);
    border:1px solid var(--line2);border-radius:999px;padding:7px 14px;cursor:pointer}
  .guide .gtab:hover{color:var(--text);border-color:var(--line2)}
  .guide .gtab.on{color:#fff;background:var(--accent);border-color:var(--accent)}
  .guide .gpane{display:none;margin-top:6px}
  .guide .gpane.on{display:block}
  .guide .gend{display:flex;gap:9px;flex-wrap:wrap;margin:22px 0 6px}
  .guide .code pre{white-space:pre;overflow:auto}
  .guide .gfaq{margin-top:6px}
  .guide .gfaq details{border-top:1px solid var(--line);padding:11px 0}
  .guide .gfaq details:first-of-type{border-top:0}
  .guide .gfaq summary{font-weight:700;font-size:13.5px;cursor:pointer}
  .guide .gfaq p{margin:7px 0 0;color:var(--muted);font-size:13px;line-height:1.85}
  .guide .gfaq code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:var(--text);
    background:var(--bg2);border:1px solid var(--line2);border-radius:6px;padding:1px 5px}
  @media(max-width:640px){
    .guide .ghero{padding:20px 16px}
    .guide .ghero h1{font-size:23px}
    .guide .gcard{padding:14px;gap:11px}
    .guide .gnum{width:29px;height:29px;flex-basis:29px;font-size:13.5px}
    .guide .gcta .btn{flex:1 1 140px;justify-content:center}
    .guide .gurl code{flex:1 1 100%;font-size:13.5px}
    .guide .gurl .btn{width:100%;justify-content:center}
    .guide .code pre{font-size:11.5px}
    .guide .gtab{font-size:12px;padding:6px 12px}
  }
  </style>
  ${COPY_CSS}
  ${flash}
  <div class="guide">
    <div class="ghero">
      <span class="gpill">دليل الربط والتكامل</span>
      <h1>إزاي تربط المنصة بأي أداة</h1>
      <p class="glead">بوابة واحدة توصلك لكل موديلاتنا من خلال واجهة برمجية واحدة متوافقة مع معايير OpenAI. مفتاح واحد ورابط واحد، وتشتغل مع أي برنامج أو مكتبة أو خدمة.</p>
      <div class="gcta">
        <button class="btn btn-primary copy" type="button" data-copy="${BASE}">انسخ الـ Base URL</button>
        <a class="btn" href="/keys">روح للمفاتيح</a>
      </div>
    </div>

    <div class="gtoc">
      <a href="#endpoint">نقطة النهاية</a>
      <a href="#auth">المصادقة</a>
      <a href="#sdks">تطبيقات وأدوات الطرف</a>
      <a href="#desktop">سطح المكتب والجوال</a>
      <a href="#tools">الأدوات الرسمية</a>
      <a href="#agents">وكلاء البرمجة</a>
      <a href="#n8n">n8n</a>
      <a href="#vision">الصور والرؤية</a>
      <a href="#faq">أسئلة شائعة</a>
    </div>

    <div class="gcard" id="endpoint">
      <div class="gnum">١</div>
      <div class="gbody">
        <h2>نقطة النهاية — Base URL</h2>
        <p>ضع هذا الرابط كـ Base URL في أي مكتبة أو أداة تدعم OpenAI.</p>
        ${copyField(BASE, "Base URL")}
        <div class="gcta" style="margin-top:12px"><a class="btn btn-sm" href="/keys">روح للمفاتيح</a></div>
      </div>
    </div>

    <div class="gcard" id="auth">
      <div class="gnum">٢</div>
      <div class="gbody">
        <h2>المصادقة</h2>
        <p>أنشئ مفتاحًا من تبويب المفاتيح، وبيتبعت في الهيدر كده:</p>
        <div class="gurl"><code>Authorization: Bearer YOUR_KEY</code><button class="btn btn-sm copy" type="button" data-copy="Authorization: Bearer YOUR_KEY">نسخ</button></div>
        <p style="margin-top:10px">المفتاح بيبدأ بـ <code dir="ltr">sk-suly-</code> وبيظهر مرة واحدة بس وقت الإنشاء. لو ضاع، اعمل مفتاح جديد وامسح القديم.</p>
      </div>
    </div>

    <div class="gcard" id="sdks">
      <div class="gnum">٣</div>
      <div class="gbody">
        <h2>تطبيقات وأدوات الطرف</h2>
        <p>المكتبات الرسمية بتاعة OpenAI بتشتغل زي ما هي — بتغيّر الـ base URL والمفتاح بس.</p>
        <div class="gtabs" data-tabs>
          <button class="gtab on" type="button" data-tab="py">Python SDK</button>
          <button class="gtab" type="button" data-tab="node">Node / JavaScript</button>
        </div>
        <div class="gpane on" data-pane="py">${codeBlock(py)}</div>
        <div class="gpane" data-pane="node">${codeBlock(node)}</div>
      </div>
    </div>

    <div class="gcard" id="desktop">
      <div class="gnum">٤</div>
      <div class="gbody">
        <h2>أدوات سطح المكتب والجوال — استخدمه كأنه ChatGPT على جهازك</h2>
        <p>أي تطبيق بيسمح بتعديل مزوّد من نوع OpenAI أو OpenAI-compatible بيشتغل بمفتاحك من غير أي تعديل في الكود.</p>
        <table class="gfields">
          <tr><th>الخانة في التطبيق</th><th>القيمة</th></tr>
          <tr><td>Base URL</td><td><code>${BASE}</code></td></tr>
          <tr><td>API Key</td><td><code>sk-suly-xxxxxxxx</code></td></tr>
          <tr><td>Model</td><td><code>${escapeHtml(M)}</code></td></tr>
        </table>
        <ol class="gsteps">
          <li>افتح إعدادات المزوّد واختار <b>OpenAI</b> أو <b>OpenAI-compatible</b>.</li>
          <li>حط الـ <b>Base URL</b> = <code dir="ltr">${BASE}</code>.</li>
          <li>حط الـ <b>API Key</b> = مفتاحك من صفحة المفاتيح.</li>
          <li>اكتب اسم الموديل اللي عايزه، مثال <code dir="ltr">${escapeHtml(M)}</code>.</li>
          <li>لو التطبيق بيسأل عن Organization أو Project سيبه فاضي.</li>
        </ol>
      </div>
    </div>

    <div class="gcard" id="tools">
      <div class="gnum">٥</div>
      <div class="gbody">
        <h2>مفتاح واحد مع الأدوات الرسمية</h2>
        <p>نفس المفتاح ونفس الرابط في أي أداة بتدعم OpenAI. اختار أداتك وامشي على الخطوات:</p>
        <div class="gtabs" data-tabs>${toolTabsHtml}</div>
        ${toolPanesHtml}
        <p style="margin-top:10px">أسماء الخيارات بتختلف شوية من نسخة لنسخة، لكن المطلوب دايمًا ثلاث قيم: <b>Base URL</b> و<b>API Key</b> و<b>Model</b>.</p>
      </div>
    </div>

    <div class="gcard" id="agents">
      <div class="gnum">٦</div>
      <div class="gbody">
        <h2>وكلاء البرمجة — Function Calling / Tool Calling</h2>
        <p>ندعم استدعاء الدوال بنفس شكل OpenAI: تبعت <code dir="ltr">tools</code> في الطلب، والموديل يرجّع <code dir="ltr">tool_calls</code>، وبعدها تبعت النتيجة في رسالة <code dir="ltr">role: "tool"</code>. الستريمنج مدعوم كمان.</p>
        ${codeBlock(toolsCode)}
        <p style="margin-top:10px">مش كل موديل بنفس القوة في استدعاء الدوال — جرّب على موديل قوي زي <code dir="ltr">${escapeHtml(M)}</code> أو أعلى.</p>
      </div>
    </div>

    <div class="gcard" id="n8n">
      <div class="gnum">٧</div>
      <div class="gbody">
        <h2>ربط بـ n8n</h2>
        <ol class="gsteps">
          <li>في n8n اعمل Credential من نوع <b>OpenAI</b>.</li>
          <li>حط <b>Base URL</b> = <code dir="ltr">${BASE}</code> والمفتاح في خانة الـ API Key.</li>
          <li>أو استخدم <b>HTTP Request</b> على <code dir="ltr">${BASE}/chat/completions</code> بنفس الهيدرز.</li>
          <li>اختار الموديل باسمه من عندنا وشغّل الـ workflow.</li>
        </ol>
      </div>
    </div>

    <div class="gcard" id="vision">
      <div class="gnum">٨</div>
      <div class="gbody">
        <h2>الصور والرؤية — Vision</h2>
        <p>ابعت الصورة كـ <code dir="ltr">image_url</code> جوه الرسالة، والموديل لازم يكون من اللي بتفهم الصور (زي <code dir="ltr">${escapeHtml(V)}</code>).</p>
        ${codeBlock(visionCode)}
      </div>
    </div>

    <div class="gcard" id="faq">
      <div class="gnum">٩</div>
      <div class="gbody">
        <h2>أسئلة شائعة</h2>
        <div class="gfaq">
          ${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}
        </div>
        <div style="margin-top:12px">${samples.map((m) => `<code class="gmodel" dir="ltr">${escapeHtml(m)}</code>`).join("")}</div>
        <div class="gcta" style="margin-top:4px"><a class="btn btn-sm" href="/models">كل الموديلات</a></div>
      </div>
    </div>

    <div class="gend">
      <button class="btn btn-primary copy" type="button" data-copy="${BASE}">انسخ الـ Base URL</button>
      <a class="btn" href="/keys">روح للمفاتيح</a>
    </div>
  </div>
  <script>
  (function(){
    var groups = document.querySelectorAll('.guide .gtabs[data-tabs]');
    for (var g = 0; g < groups.length; g++) {
      (function(group){
        var scope = group.parentNode;
        group.addEventListener('click', function(e){
          var btn = e.target.closest ? e.target.closest('.gtab') : null;
          if (!btn) return;
          var key = btn.getAttribute('data-tab');
          var tabs = group.querySelectorAll('.gtab');
          for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i] === btn);
          var panes = scope.querySelectorAll('.gpane[data-pane]');
          for (var j = 0; j < panes.length; j++) panes[j].classList.toggle('on', panes[j].getAttribute('data-pane') === key);
        });
      })(groups[g]);
    }
  })();
  </script>`;
  return shell({ title: "دليل الربط خطوة بخطوة", user, active: "guide", body, path: "/guide" });
}
