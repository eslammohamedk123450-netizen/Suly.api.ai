// بيانات المساعدة المشتركة + فقاعة المساعدة اللي بتظهر في كل صفحة.
// نفس قائمة الأسئلة بتغذّي: صفحة /support، البحث في الفقاعة، وصفحات /help.
import { escapeHtml } from "../lib/http.js";

export const SUPPORT_EMAIL = "support@suly.cloud";
export const SUPPORT_SUBJECT = "مساعدة في Suly AI";

/** أكواد الأخطاء زي ما الـ API بيرجّعها بالظبط (src/routes/api.js) */
export const ERRORS = [
  {
    status: "401",
    code: "missing_api_key / invalid_api_key / api_key_disabled",
    meaning: "مفيش مفتاح في الهيدر، أو المفتاح غلط، أو المفتاح متوقف.",
    fix: "تأكد إن الهيدر شكله Authorization: Bearer sk-suly-... ومفيش مسافات زيادة، ولو المفتاح متوقف اعمل واحد جديد من صفحة المفاتيح.",
  },
  {
    status: "403",
    code: "account_disabled",
    meaning: "الحساب نفسه موقوف، مش المفتاح.",
    fix: "كلم الدعم من بريدك المسجّل.",
  },
  {
    status: "400",
    code: "invalid_json / missing_model / invalid_messages / stream_not_supported",
    meaning: "الطلب نفسه فيه مشكلة: الجسم مش JSON صالح، أو حقل model ناقص، أو messages فاضية، أو الطلب فيه stream.",
    fix: "راجع اسم الموديل وصيغة الرسائل، وشيل stream: true — الردود المتدفقة مش مدعومة دلوقتي.",
  },
  {
    status: "402",
    code: "insufficient_balance",
    meaning: "الرصيد وصل صفر.",
    fix: "اطلب من الإدارة تضيف رصيد، وبعدها الطلبات بترجع تشتغل.",
  },
  {
    status: "404",
    code: "model_not_found / not_found",
    meaning: "اسم الموديل مش من أسماءنا أو موقوف، أو المسار غلط.",
    fix: "استخدم اسم من صفحة الموديلات، وتأكد إن المسار /v1/chat/completions.",
  },
  {
    status: "429",
    code: "daily_cap_reached",
    meaning: "وصلت للحد اليومي المسموح لحسابك.",
    fix: "الحد بيتصفّر مع أول يوم جديد بتوقيت القاهرة، أو اطلب رفعه.",
  },
  {
    status: "503",
    code: "model_unpriced",
    meaning: "الموديل موجود بس سعره لسه مش متحدد من الإدارة.",
    fix: "استخدم موديل سعره متحدد دلوقتي، أو ابعت لنا نحدد سعر الموديل ده.",
  },
  {
    status: "500",
    code: "upstream_not_configured / provider_unknown",
    meaning: "إعداد المزوّد ناقص على السيرفر.",
    fix: "دي مشكلة عندنا مش عندك — ابعت لنا وقت المشكلة.",
  },
  {
    status: "502",
    code: "upstream_error",
    meaning: "مزوّد الموديل رجّع خطأ.",
    fix: "جرّب تاني بعد لحظة. لو بتتكرر ابعت لنا وقتها.",
  },
];

/** الأسئلة: نفس النص بيظهر في صفحة الدعم وفي الفقاعة. */
export const FAQ = [
  {
    id: "key",
    q: "إزاي أعمل مفتاح API؟",
    a: "من صفحة المفاتيح: اضغط «إنشاء مفتاح جديد»، اكتب اسم للمفتاح، وانسخ المفتاح اللي هيظهر. المفتاح الكامل بيظهر مرة واحدة بس.",
    href: "/help/api-key",
    tags: "مفتاح api key انشاء توليد مفتاح جديد",
  },
  {
    id: "base-url",
    q: "إيه العنوان الأساسي وإزاي أصادق؟",
    a: "العنوان الأساسي هو https://api.suly.cloud/v1 ومسار الشات /v1/chat/completions. المصادقة بهيدر Authorization: Bearer والمفتاح بتاعك بعده.",
    href: "/docs",
    tags: "base url عنوان مصادقة bearer هيدر endpoint",
  },
  {
    id: "charging",
    q: "الرصيد بيتخصم إزاي؟",
    a: "كل طلب ناجح بيتخصم تمنه من الرصيد بعد ما الرد ييجي، على حسب عدد التوكنز الداخلة والخارجة وسعر الموديل بالجنيه.",
    href: "/help/balance-and-limits",
    tags: "رصيد تكلفة خصم توكنز محاسبة فلوس جنيه",
  },
  {
    id: "daily-limit",
    q: "الحد اليومي بيتحسب إزاي؟",
    a: "الحد اليومي بيتحسب بتوقيت القاهرة، وبيتصفّر مع أول يوم جديد. لو الحد صفر يبقى مفيش حد. لما توصل الحد الطلبات بترجع 429.",
    href: "/help/balance-and-limits",
    tags: "حد يومي ليميت 429 قاهرة",
  },
  {
    id: "errors",
    q: "كل كود خطأ معناه إيه؟",
    a: "401 مفتاح غلط أو متوقف، 402 الرصيد خلص، 429 وصلت الحد اليومي، 400 الطلب نفسه فيه مشكلة، 404 الموديل أو المسار مش موجود، 503 سعر الموديل لسه مش متحدد، 502 مشكلة عند مزوّد الموديل.",
    href: "/support#errors",
    tags: "خطأ اخطاء error 401 402 429 400 404 500 502 503",
  },
  {
    id: "topup",
    q: "إزاي أزوّد الرصيد؟",
    a: "من صفحة الرصيد والشحن: اختار باكدج، اضغط «اطلب شحن»، والإدارة بتراجع الطلب. أول ما يتوافق المبلغ بيظهر في رصيدك. مفيش دفع بالكارت على الموقع، وعندك طلب معلق واحد في المرة.",
    href: "/billing",
    tags: "شحن رصيد تزويد دفع فلوس جنيه",
  },
  {
    id: "levels",
    q: "أختار موديل إزاي؟",
    a: "عندنا أكتر من مستوى: Suly Onyx للشات والمهام اليومية وبيكلّف أقل، وSuly Apex للتحليل والكتابة الطويلة وبيكلّف أكتر. الأسماء الكاملة والأسعار في صفحة الموديلات.",
    href: "/help/model-levels",
    tags: "موديل موديلات onyx apex اختيار فرق مستوى",
  },
  {
    id: "stream",
    q: "الردود المتدفقة (stream) مدعومة؟",
    a: "لأ دلوقتي. الطلب اللي فيه stream: true بيرجع 400 بكود stream_not_supported، والرد بييجي كامل مرة واحدة.",
    href: "/docs",
    tags: "stream تدفق رد متدفق",
  },
  {
    id: "lost-key",
    q: "المفتاح ضاع مني، أعمل إيه؟",
    a: "المفتاح مش بيتخزن عندنا كنص، فمش بنقدر نعرضه تاني. اعمل مفتاح جديد من صفحة المفاتيح، ولو القديم لسه شغال أوقفه.",
    href: "/help/api-key",
    tags: "ضاع فقدت مفتاح نسيت ايقاف الغاء",
  },
];

/** فهرس مقالات المساعدة */
export const ARTICLES = [
  {
    slug: "api-key",
    title: "البداية: مفتاحك الأول",
    summary: "من إنشاء المفتاح لحد أول طلب ناجح، وإيه اللي بيعمل 401.",
  },
  {
    slug: "model-levels",
    title: "تختار موديل إزاي",
    summary: "الفرق بين مستويات الموديلات عندنا، وامتى تختار الأرخص.",
  },
  {
    slug: "balance-and-limits",
    title: "الرصيد والحدود",
    summary: "الرصيد بيتخصم إمتى، الحد اليومي، والاستهلاك بتاعك فين.",
  },
];

export function mailtoUrl(subject = "", body = "") {
  const parts = [];
  if (subject) parts.push("subject=" + encodeURIComponent(subject));
  if (body) parts.push("body=" + encodeURIComponent(body));
  return `mailto:${SUPPORT_EMAIL}${parts.length ? "?" + parts.join("&") : ""}`;
}

export function articleBySlug(slug) {
  return ARTICLES.find((a) => a.slug === slug) || null;
}

const WIDGET_CSS = `
.help-fab{position:fixed;left:16px;bottom:16px;z-index:60;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border-radius:999px;border:1px solid var(--accent-line, rgba(124,92,255,.30));background:linear-gradient(135deg,#7C5CFF,#5B7CFF);color:#fff;box-shadow:0 8px 22px rgba(0,0,0,.5);cursor:pointer}
.help-fab svg{width:21px;height:21px}
.help-fab:hover{filter:brightness(1.08)}
.help-fab:focus-visible,.help-panel:focus-visible{outline:2px solid var(--accent, #7C5CFF);outline-offset:2px}
.help-panel{color:#EDF1F7;position:fixed;left:16px;bottom:70px;z-index:60;width:350px;max-width:calc(100vw - 32px);max-height:min(68vh,500px);display:none;flex-direction:column;background:var(--panel, #0D1016);border:1px solid var(--line2, rgba(255,255,255,.13));border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.6);overflow:hidden;direction:rtl;text-align:right}
.help-panel.open{display:flex}
.help-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 13px;border-bottom:1px solid var(--line, rgba(255,255,255,.07));font-size:13.5px;color:#EDF1F7}
.help-head strong{color:#EDF1F7;font-weight:700}
.help-x{background:none;border:none;color:var(--muted, #8A93A3);font-size:14px;line-height:1;cursor:pointer;padding:4px 6px;border-radius:7px;font-family:inherit}
.help-x:hover{background:rgba(255,255,255,.07);color:var(--text, #EDF1F7)}
.help-search{padding:9px 11px;border-bottom:1px solid var(--line, rgba(255,255,255,.07))}
.help-search input{width:100%;padding:8px 10px;border-radius:9px;font-size:13px;background:#0A0D12;border:1px solid rgba(255,255,255,.13);color:#EDF1F7;font-family:inherit;outline:none}
.help-search input::placeholder{color:#5C6575}
.help-search input:focus{border-color:rgba(124,92,255,.7);box-shadow:0 0 0 3px rgba(124,92,255,.14)}
.help-list{overflow-y:auto;padding:2px 0;flex:1 1 auto;-webkit-overflow-scrolling:touch}
.help-item{padding:9px 13px;border-bottom:1px solid rgba(255,255,255,.045)}
.help-item:last-child{border-bottom:none}
.help-q{font-size:13px;font-weight:700;margin-bottom:2px;color:#EDF1F7}
.help-a{font-size:12px;color:#8A93A3;line-height:1.6}
.help-more{display:inline-block;margin-top:4px;font-size:11.5px}
.help-empty{padding:13px;font-size:12px;color:var(--muted, #8A93A3);margin:0}
.help-foot{display:flex;gap:7px;align-items:center;padding:9px 11px;border-top:1px solid var(--line, rgba(255,255,255,.07));flex-wrap:wrap}
.help-btn{display:inline-flex;align-items:center;justify-content:center;flex:1 1 auto;padding:7px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.04);color:#EDF1F7;font:inherit;font-size:12.5px;font-weight:600;text-decoration:none;cursor:pointer}
.help-btn:hover{background:rgba(255,255,255,.08);text-decoration:none}
.help-btn-primary{background:linear-gradient(135deg,#7C5CFF,#5B7CFF);border-color:transparent;color:#fff;font-weight:700}
.help-btn-primary:hover{filter:brightness(1.08)}
@media(max-width:640px){
  .help-fab{left:12px;bottom:12px;width:42px;height:42px}
  .help-fab svg{width:20px;height:20px}
  .help-panel{left:12px;right:12px;bottom:62px;width:auto;max-width:none;max-height:min(60vh,420px)}
}
`;

export function helpCss() {
  return WIDGET_CSS;
}

const WIDGET_JS = `
(function () {
  var fab = document.getElementById('helpFab');
  var panel = document.getElementById('helpPanel');
  if (!fab || !panel) return;
  var input = document.getElementById('helpSearch');
  var list = document.getElementById('helpList');
  var closeBtn = document.getElementById('helpClose');
  var dataEl = document.getElementById('helpFaqData');
  var items = [];
  try { items = JSON.parse((dataEl && dataEl.textContent) || '[]'); } catch (e) { items = []; }
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\\u064B-\\u0652\\u0670\\u0640]/g, '')
      .replace(/[\\u0623\\u0625\\u0622\\u0671]/g, '\\u0627')
      .replace(/\\u0649/g, '\\u064A')
      .replace(/\\u0629/g, '\\u0647')
      .replace(/\\s+/g, ' ')
      .trim();
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  for (var i = 0; i < items.length; i++) {
    items[i]._n = norm(items[i].q + ' ' + items[i].a + ' ' + (items[i].tags || ''));
  }
  function render(q) {
    var nq = norm(q);
    var out = [];
    for (var i = 0; i < items.length; i++) {
      if (!nq || items[i]._n.indexOf(nq) >= 0) out.push(items[i]);
    }
    if (!out.length) {
      list.innerHTML = '<p class="help-empty">مفيش سؤال مطابق. ابعت لنا من زر «تواصل الآن» تحت.</p>';
      return;
    }
    var html = '';
    for (var j = 0; j < out.length; j++) {
      var it = out[j];
      html += '<div class="help-item"><div class="help-q">' + esc(it.q) + '</div><div class="help-a">' + esc(it.a) + '</div>';
      if (it.href) html += '<a class="help-more" href="' + esc(it.href) + '">التفاصيل</a>';
      html += '</div>';
    }
    list.innerHTML = html;
  }
  function open() {
    panel.classList.add('open');
    fab.setAttribute('aria-expanded', 'true');
    render(input ? input.value : '');
    if (input) input.focus();
  }
  function close() {
    panel.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
  }
  fab.addEventListener('click', function (e) {
    e.stopPropagation();
    if (panel.classList.contains('open')) close(); else open();
  });
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (input) input.addEventListener('input', function () { render(input.value); });
  if (input) input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') e.preventDefault();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel.classList.contains('open')) close();
  });
  document.addEventListener('click', function (e) {
    if (!panel.classList.contains('open')) return;
    if (panel.contains(e.target) || fab.contains(e.target)) return;
    close();
  });
})();
`;

/**
 * فقاعة المساعدة: زر صغير في الركن + بانل فيه بحث في الأسئلة وزر مراسلة الدعم.
 * بتتحقن في كل صفحة من shell() في layout.js.
 */
export function helpBubble() {
  const data = JSON.stringify(
    FAQ.map((f) => ({ q: f.q, a: f.a, href: f.href || "", tags: f.tags || "" }))
  )
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `
<button class="help-fab" id="helpFab" type="button" aria-expanded="false" aria-controls="helpPanel" aria-label="المساعدة والدعم" title="المساعدة والدعم">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9.2 8.8a2.9 2.9 0 1 1 3.9 2.75c-.85.34-1.3 1.05-1.3 1.95v.2"/><circle cx="11.8" cy="17.4" r="1" fill="currentColor" stroke="none"/></svg>
</button>
<div class="help-panel" id="helpPanel" role="dialog" aria-label="المساعدة">
  <div class="help-head">
    <strong>المساعدة</strong>
    <button class="help-x" id="helpClose" type="button" aria-label="إغلاق">✕</button>
  </div>
  <div class="help-search">
    <input id="helpSearch" type="search" placeholder="دوّر على سؤال…" autocomplete="off" aria-label="ابحث في الأسئلة">
  </div>
  <div class="help-list" id="helpList">
    <noscript><p class="help-empty">البحث محتاج JavaScript. <a href="/support">صفحة الدعم</a> فيها نفس الأسئلة.</p></noscript>
  </div>
  <div class="help-foot">
    <a class="help-btn help-btn-primary" href="${escapeHtml(mailtoUrl(SUPPORT_SUBJECT))}">تواصل الآن</a>
    <a class="help-btn" href="/support">صفحة الدعم</a>
  </div>
</div>
<script type="application/json" id="helpFaqData">${data}</script>
<script>${WIDGET_JS}</script>`;
}
