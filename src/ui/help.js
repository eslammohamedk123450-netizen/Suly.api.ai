// بيانات المساعدة المشتركة + فقاعة المساعدة اللي بتظهر في كل صفحة.
import { SOLINA_AVATAR } from "./avatar.js";
// نفس قائمة الأسئلة بتغذّي: صفحة /support، البحث في الفقاعة، وصفحات /help.
import { escapeHtml } from "../lib/http.js";
import { MD_JS, MD_CSS } from "../lib/markdown.js";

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
    fix: "اطلب شحن رصيد من صفحة الرصيد والشحن، وبعد ما يتضاف الطلبات بترجع تشتغل.",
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
    meaning: "الموديل موجود بس سعره لسه مش متحدد.",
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
    a: "من صفحة الرصيد والشحن: اختار باكدج، اضغط «اطلب شحن»، والطلب بيتراجع. أول ما يتوافق المبلغ بيظهر في رصيدك. مفيش دفع بالكارت على الموقع، وعندك طلب معلق واحد في المرة.",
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
  {
    id: "pay-egp",
    q: "أقدر أدفع بالجنيه المصري؟",
    a: "أيوه، الدفع كله بالجنيه المصري: بتحوّل من محفظة إلكترونية (فودافون كاش أو أي محفظة موبايل) — أو انستاباي أو تحويل بنكي حسب المتاح في صفحة الشحن — وترفع صورة التحويل، والرصيد بيتضاف بعد المراجعة. مفيش كارت أجنبي.",
    href: "/billing",
    tags: "دفع جنيه مصري فودافون كاش محفظة انستاباي تحويل بنكي دفع محلي شحن",
  },
  {
    id: "no-sub",
    q: "فيه اشتراك شهري؟",
    a: "لأ. Suly AI دفع بالاستهلاك: بتشحن رصيد باللي تحبه (أقل مبلغ 5 جنيه) وبعدها كل طلب بيتخصم بسعره. مفيش اشتراك شهري، مفيش تجديد تلقائي، ومفيش خصم تلقائي.",
    href: "/refunds",
    tags: "اشتراك شهري تجديد تلقائي خصم تلقائي دفع بالاستهلاك",
  },
  {
    id: "cheapest",
    q: "إيه أرخص موديل؟",
    a: "أرخص موديل عندنا Suly Onyx 3.0، وبعده Onyx 4. الأسعار بالجنيه لكل مليون توكن (إدخال وإخراج) في جدول الأسعار في الصفحة الرئيسية.",
    href: "/#prices",
    tags: "أرخص ارخص موديل سعر رخيص توفير جنيه",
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
.help-fab{position:fixed;left:16px;bottom:16px;z-index:60;display:inline-flex;align-items:center;justify-content:center;width:62px;height:62px;padding:0;border-radius:999px;border:none;background:#FFFFFF;box-shadow:0 0 0 1px rgba(27,35,52,.06),0 14px 30px -12px rgba(77,107,254,.55);cursor:pointer;overflow:hidden}
.help-fab img{width:100%;height:100%;display:block;border-radius:999px}
.help-fab:hover{transform:translateY(-1px);box-shadow:0 0 0 1px rgba(27,35,52,.08),0 18px 34px -12px rgba(77,107,254,.65)}
.help-fab:focus-visible,.help-panel:focus-visible{outline:2px solid #4D6BFE;outline-offset:3px}
.help-panel{color:#1B2436;position:fixed;left:16px;bottom:88px;z-index:60;width:364px;max-width:calc(100vw - 32px);height:min(72vh,540px);display:none;flex-direction:column;background:#fff;border:1px solid #E4EAF5;border-radius:18px;box-shadow:0 26px 60px -24px rgba(16,32,64,.4);overflow:hidden;direction:rtl;text-align:right}
.help-panel.open{display:flex}
.help-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid #EEF2F9;background:#fff}
.help-ava{width:40px;height:40px;flex:0 0 40px;border-radius:999px;display:block;box-shadow:0 0 0 1px rgba(27,35,52,.06)}
.help-who{display:flex;align-items:center;gap:10px;min-width:0}
.help-who strong{display:block;font-size:14px;font-weight:800;color:#0E1729;line-height:1.2}
.help-who small{display:block;font-size:12px;color:#7C889B;line-height:1.4;margin-top:2px}
.help-dot{width:8px;height:8px;border-radius:999px;background:#12B76A;flex:0 0 auto;box-shadow:0 0 0 3px rgba(18,183,106,.16)}
.help-head-btns{display:flex;align-items:center;gap:6px}
.help-clear{padding:4px 9px;border-radius:8px;border:1px solid #E2E8F4;background:#fff;color:#6B7789;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.help-clear:hover{background:#F3F6FE;color:#1B2436}
.help-x{background:none;border:none;color:#7C889B;font-size:14px;line-height:1;cursor:pointer;padding:5px 7px;border-radius:8px;font-family:inherit}
.help-x:hover{background:#F1F5FD;color:#1B2436}
.help-list{overflow-y:auto;padding:12px;flex:1 1 auto;min-height:0;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:9px}
.help-msg{max-width:90%;padding:10px 12px;border-radius:14px;font-size:12.8px;line-height:1.7;display:flex;flex-direction:column;gap:7px}
.help-msg.bot{align-self:flex-start;background:#F4F7FC;border:1px solid #E8EEF8;border-bottom-right-radius:6px;color:#1B2436}
.help-msg.me{align-self:flex-end;background:linear-gradient(135deg,#4D6BFE,#6E8BFF);color:#fff;border-bottom-left-radius:6px}
.help-msg.err{background:#FFF5F5;border-color:#FBD5D5;color:#B42318}
.help-txt{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;min-width:0}
.help-msg .cd.blk{display:block;width:100%;margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.help-msg .cd{display:inline-block;direction:ltr;unicode-bidi:isolate;text-align:left;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;line-height:1.5;background:#EEF2FB;border:1px solid #DCE4F2;border-radius:7px;padding:2px 7px;margin:2px 0;color:#23324A}
.help-act{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.help-goto{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:10px;background:#EEF2FF;border:1px solid #C9D6FF;color:#22399C;font-size:12px;font-weight:800;text-decoration:none}
.help-goto:hover{background:#E3E9FF;text-decoration:none}
.help-chips{display:flex;flex-wrap:wrap;gap:6px;padding:2px 2px 0}
.help-chip{padding:6px 10px;border-radius:999px;border:1px solid #DFE6F2;background:#fff;color:#3E4B60;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.help-chip:hover{background:#F4F7FE;border-color:#CBD6EA;color:#0E1729}
.help-chip.help-chip-link{display:inline-flex;align-items:center;gap:5px;text-decoration:none;border-style:dashed}
.help-typing{display:inline-flex;gap:4px;align-items:center;height:12px}
.help-typing i{width:5px;height:5px;border-radius:999px;background:#9AA6B8;display:block;animation:helpBlink 1s infinite}
.help-typing i:nth-child(2){animation-delay:.15s}
.help-typing i:nth-child(3){animation-delay:.3s}
@keyframes helpBlink{0%,60%,100%{opacity:.25}30%{opacity:1}}
.help-compose{display:flex;gap:7px;padding:10px 12px;border-top:1px solid #EEF2F9;background:#fff}
.help-compose input{flex:1 1 auto;min-width:0;padding:10px 12px;border-radius:11px;font-size:13px;background:#fff;border:1px solid #DFE6F2;color:#0E1729;font-family:inherit;outline:none}
.help-compose input::placeholder{color:#98A2B3}
.help-compose input:focus{border-color:#4D6BFE;box-shadow:0 0 0 3px rgba(77,107,254,.14)}
.help-compose button{padding:0 15px;border-radius:11px;border:none;background:linear-gradient(135deg,#4D6BFE,#6E8BFF);color:#fff;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}
.help-compose button:disabled{opacity:.5;cursor:default}
.help-foot{display:flex;gap:14px;align-items:center;justify-content:center;padding:9px 12px;border-top:1px solid #EEF2F9;font-size:12.5px;color:#7C889B;background:#FCFDFF}
.help-foot a{color:#7C889B;font-weight:600}
.help-foot a:hover{color:#3B5BF5;text-decoration:none}
@media(max-width:640px){
  .help-fab{left:12px;bottom:12px;width:54px;height:54px}
  .help-panel{left:12px;right:12px;bottom:76px;width:auto;max-width:none;height:min(76vh,600px)}
}

${MD_CSS}
`;

export function helpCss() {
  return WIDGET_CSS;
}

const WIDGET_JS = `
${MD_JS}
(function () {
  var fab = document.getElementById('helpFab');
  var panel = document.getElementById('helpPanel');
  if (!fab || !panel) return;
  var list = document.getElementById('helpList');
  var form = document.getElementById('helpForm');
  var input = document.getElementById('helpInput');
  var sendBtn = document.getElementById('helpSend');
  var closeBtn = document.getElementById('helpClose');
  var history = [];
  var historyTs = 0;
  // المدة الوحيدة اللي بتتحكم في مسح محادثة سولينا: بعد آخر رسالة بدقيقتين المحادثة بتتمسح لوحدها.
  // عايز تغيّر المدة؟ غيّر الرقم ده وبس — كل حاجة تانية بتقرأ منه.
  var CHAT_TTL_MS = 2 * 60 * 1000;
  var HISTORY_MS = CHAT_TTL_MS; // ذاكرة الموديل بنفس النافذة، مش أطول منها
  var busy = false;
  var started = false;
  var rendered = false;

  // المحادثة بتتحفظ في المتصفح، فبترجع كاملة بعد قفل الأيقونة أو reload أو قفل التاب.
  var STORE_KEY = 'suly-solina-chat-v1';
  var MAX_STORED = 60;
  var stored = [];

  function loadStore() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.msgs || !o.msgs.length) return null;
      return o;
    } catch (e) { return null; }
  }
  function saveStore() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify({ ts: Date.now(), msgs: stored.slice(-MAX_STORED) })); } catch (e) {}
  }
  // مسح المحادثة: المخزّن + اللي معروض + اللي بيتبعت للموديل.
  function clearChat() {
    stored = []; history = []; historyTs = 0; started = false; rendered = true;
    try { window.localStorage.removeItem(STORE_KEY); } catch (e) {}
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    list.innerHTML = '';
    greeting();
  }
  // المؤقّت بيرجع من الأول مع كل رسالة، فمش بيمسح وسط كلام شغّال.
  var idleTimer = null;
  function armIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { idleTimer = null; clearChat(); }, CHAT_TTL_MS);
  }

  function pushStored(role, text, link) {
    stored.push({ r: role, t: String(text == null ? '' : text), l: link && link.path ? { path: link.path, label: link.label || '' } : null });
    stored = stored.slice(-MAX_STORED);
    saveStore();
    armIdleTimer();
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function scrollDown() { list.scrollTop = list.scrollHeight; }

  // أي سطر كود أو هيدر بيتحول بلوك LTR لوحده على سطر مستقل، والأجزاء القصيرة وسط الكلام بتبقى شيب صغير.
  function codeify(safe) {
    var lines = safe.split('\\n');
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var t = line.trim();
      if (/^(Authorization:|Bearer |curl |GET |POST |-H |sk-suly-|https?:\\/\\/)/i.test(t)) {
        out.push('<code class="cd blk">' + t + '</code>');
        continue;
      }
      out.push(line
        .replace(/(Authorization:\\s*Bearer[^<\\n]*)/g, '<code class="cd">$1</code>')
        .replace(/(https?:\\/\\/[^ <>"]+)/g, '<code class="cd">$1</code>')
        .replace(/(sk-suly-[A-Za-z0-9_-]+)/g, '<code class="cd">$1</code>')
        .replace(/(\\/v1\\/[A-Za-z0-9_\\/-]+)/g, '<code class="cd">$1</code>'));
    }
    return out.join('\\n');
  }

  function bubble(cls, text) {
    var d = document.createElement('div');
    d.className = 'help-msg ' + cls;
    if (text) {
      var t = document.createElement('div');
      t.className = 'help-txt';
      if (cls === 'bot') { t.className = 'help-txt md'; t.innerHTML = mdToHtml(text); } else { t.innerHTML = codeify(esc(text)); }
      d.appendChild(t);
    }
    list.appendChild(d);
    scrollDown();
    return d;
  }

  function chipsRow(container, qs) {
    var row = document.createElement('div');
    row.className = 'help-chips';
    for (var i = 0; i < qs.length; i++) {
      (function (q) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'help-chip';
        b.textContent = q;
        b.addEventListener('click', function () { send(q); });
        row.appendChild(b);
      })(qs[i]);
    }
    container.appendChild(row);
    scrollDown();
  }

  function greeting() {
    if (started) return;
    started = true;
    bubble('bot', 'أهلاً، أنا سولينا، مساعدة شركة سولي تكنولوجيز. اسألني عن الموديلات، المفاتيح، الرصيد، أو أي خطوة على صفحات المنصة.');
    var chips = document.createElement('div');
    chips.className = 'help-chips';
    var qs = ['إزاي أعمل مفتاح API؟', 'إزاي أزوّد رصيدي؟', 'إيه الفرق بين Onyx و Apex؟'];
    for (var i = 0; i < qs.length; i++) {
      (function (q) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'help-chip';
        b.textContent = q;
        b.addEventListener('click', function () { send(q); });
        chips.appendChild(b);
      })(qs[i]);
    }
    var linkChip = document.createElement('a');
    linkChip.className = 'help-chip help-chip-link';
    linkChip.href = '/guide';
    linkChip.textContent = 'إزاي أربط الخدمة؟ ←';
    chips.appendChild(linkChip);
    list.appendChild(chips);
    scrollDown();
  }

  // الزرار دايمًا في صف لوحده تحت الرد.
  function addLink(container, link) {
    if (!link || !link.path) return;
    var row = document.createElement('div');
    row.className = 'help-act';
    var a = document.createElement('a');
    a.className = 'help-goto';
    a.href = link.path;
    a.textContent = 'افتح ' + (link.label || link.path) + ' ←';
    row.appendChild(a);
    container.appendChild(row);
    scrollDown();
  }

  function fail(text) {
    var d = bubble('bot err', text);
    addLink(d, { path: '/support', label: 'صفحة الدعم' });
  }

  function send(question) {
    var q = String(question || '').trim();
    if (!q || busy) return;
    // لو عدّت ٥ دقايق من غير كلام، بنمسح اللي فات ونبدأ من الأول.
    if (historyTs && Date.now() - historyTs > HISTORY_MS) { history = []; historyTs = 0; }
    busy = true;
    if (sendBtn) sendBtn.disabled = true;
    if (input) { input.value = ''; }
    bubble('me', q);
    pushStored('me', q, null);
    var typing = document.createElement('div');
    typing.className = 'help-msg bot';
    typing.innerHTML = '<span class="help-typing"><i></i><i></i><i></i></span>';
    list.appendChild(typing);
    scrollDown();

    fetch('/assistant/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: q, history: history.slice(-6), history_ts: historyTs })
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false, message: 'حصلت مشكلة في الاتصال.' }; }); })
      .then(function (data) {
        if (typing.parentNode) typing.parentNode.removeChild(typing);
        if (data && data.ok && data.answer) {
          var d = bubble('bot', data.answer);
          if (data.link) addLink(d, data.link);
          pushStored('bot', data.answer, data.link);
          history.push({ role: 'user', content: q });
          history.push({ role: 'assistant', content: String(data.answer).slice(0, 600) });
          history = history.slice(-6);
          historyTs = Date.now();
        } else if (data && data.suggestions && data.suggestions.length) {
          var bd = bubble('bot err', data.message || 'سولينا مشغولة شوية دلوقتي — جرّب تاني بعد لحظة.');
          chipsRow(bd, data.suggestions);
        } else {
          fail((data && data.message) || 'مش قادر أجاوب دلوقتي. جرّب تاني بعد لحظة.');
        }
      })
      .catch(function () {
        if (typing.parentNode) typing.parentNode.removeChild(typing);
        fail('مش قادر أوصل للسيرفر دلوقتي. جرّب تاني بعد لحظة.');
      })
      .then(function () {
        busy = false;
        if (sendBtn) sendBtn.disabled = false;
        if (input) input.focus();
      });
  }

  function restore() {
    var saved = loadStore();
    if (!saved) { greeting(); return; }
    // محادثة أقدم من النافذة بتتمسح من غير ما تتعرض أصلًا.
    if (Date.now() - (saved.ts || 0) > CHAT_TTL_MS) {
      try { window.localStorage.removeItem(STORE_KEY); } catch (e) {}
      greeting();
      return;
    }
    stored = saved.msgs.slice();
    for (var i = 0; i < stored.length; i++) {
      var m = stored[i];
      var d = bubble(m.r === 'me' ? 'me' : 'bot', m.t);
      if (m.l && m.l.path) addLink(d, m.l);
    }
    // ذاكرة الموديل تفضل ٥ دقايق: بعد كده الردود بتبدأ من غير سياق، لكن الكلام نفسه بيفضل معروض.
    if (Date.now() - (saved.ts || 0) <= HISTORY_MS) {
      var tail = stored.slice(-6);
      history = tail.map(function (x) { return { role: x.r === 'me' ? 'user' : 'assistant', content: x.t.slice(0, 600) }; });
      historyTs = saved.ts || 0;
    }
    armIdleTimer();
    scrollDown();
  }

  function open() {
    panel.classList.add('open');
    fab.setAttribute('aria-expanded', 'true');
    if (!rendered) { rendered = true; restore(); }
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
  var clearBtn = document.getElementById('helpClear');
  if (clearBtn) clearBtn.addEventListener('click', function () {
    clearChat();
    if (input) input.focus();
  });
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    send(input ? input.value : '');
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
 * فقاعة سولينا: زر في الركن + بانل شات بيرد من مزوّد المنصة.
 * بتتحقن في كل صفحة من shell() في layout.js.
 */
export function helpBubble() {
  return `
<button class="help-fab" id="helpFab" type="button" aria-expanded="false" aria-controls="helpPanel" aria-label="سولينا — مساعدة سولي تكنولوجيز" title="سولينا">
  <img src="${SOLINA_AVATAR}" alt="" aria-hidden="true">
</button>
<div class="help-panel" id="helpPanel" role="dialog" aria-label="سولينا">
  <div class="help-head">
    <div class="help-who">
      <img class="help-ava" src="${SOLINA_AVATAR}" alt="">
      <div><strong>سولينا</strong><small>مساعدة شركة سولي تكنولوجيز</small></div>
    </div>
    <div class="help-head-btns">
      <button class="help-clear" id="helpClear" type="button" title="مسح المحادثة">مسح</button>
      <button class="help-x" id="helpClose" type="button" aria-label="إغلاق">✕</button>
    </div>
  </div>
  <div class="help-list" id="helpList" aria-live="polite"></div>
  <form class="help-compose" id="helpForm" autocomplete="off">
    <input id="helpInput" type="text" maxlength="500" placeholder="اكتب سؤالك…" aria-label="سؤالك">
    <button type="submit" id="helpSend">إرسال</button>
  </form>
  <div class="help-foot"><a href="/support">صفحة الدعم</a><a href="/help">مقالات المساعدة</a></div>
</div>
<script>${WIDGET_JS}</script>`;
}
