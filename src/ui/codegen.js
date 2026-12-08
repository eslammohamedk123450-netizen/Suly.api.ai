// صفحة توليد كود المساعد سولينا — صفحة مستقلة على دومين البوابة.
// مش مربوطة بالبوابة: مفيش shell، مفيش قوايم، مفيش لينكات ليها من أي صفحة، ومفيش منطق بوابة جواها.
import { BRAND_LOGO, BRAND_NAME } from "./brand.js";

export function codegenPage() {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<meta name="robots" content="noindex,nofollow,noarchive" />
<meta name="theme-color" content="#F7F8FC" />
<title>نظام سولي الدراسي</title>
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
<style>
  :root{
    --accent:#4D6BFE; --accent2:#6E8BFF;
    --text:#0E1729; --muted:#6B7789; --line:#E6EBF3; --panel:#FFFFFF; --bg:#F7F8FC;
  }
  *{box-sizing:border-box}
  html{margin:0;height:100%}
  body{margin:0;min-height:100%}
  body{
    background:
      radial-gradient(900px 480px at 50% -180px, rgba(77,107,254,.10), transparent 70%),
      var(--bg);
    color:var(--text);
    font-family:system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Kufi Arabic",sans-serif;
    -webkit-font-smoothing:antialiased;
    display:flex;flex-direction:column;
    padding:26px 18px 26px;min-height:100dvh;
  }
  .wrap{width:100%;max-width:430px;margin:0 auto;flex:1 1 auto;display:flex;flex-direction:column;justify-content:center;min-height:0}
  .brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:22px}
  .brand img{width:44px;height:44px;border-radius:12px;display:block;box-shadow:0 8px 20px -10px rgba(27,35,52,.45)}
  .brand span{font-size:12.5px;font-weight:800;letter-spacing:.2px;color:#1B2334}
  .card{
    background:var(--panel);border:1px solid var(--line);border-radius:20px;
    padding:26px 22px 22px;box-shadow:0 26px 60px -34px rgba(16,32,64,.45);
  }
  h1{margin:0 0 10px;font-size:24px;line-height:1.35;letter-spacing:-.3px;text-align:center}
  .sub{margin:0 0 20px;font-size:12.5px;line-height:1.85;color:var(--muted);text-align:center}
  button{font-family:inherit}
  /* الخانة وبوكس الكود في نفس المكان بالظبط: مساحة ثابتة، فالصفحة ما بتنطّش. */
  .slot{position:relative;display:flex;flex-direction:column;justify-content:center;min-height:110px}
  .entry{position:relative}
  .entry[hidden]{display:none}
  .lab{display:block;margin:0 2px 8px;font-size:12.5px;font-weight:700;color:#3E4B60}
  .inp{
    width:100%;height:50px;border-radius:13px;border:1px solid #DCE3EF;background:#FBFCFE;
    padding:0 14px;font-family:inherit;font-size:15px;color:var(--text);
    transition:border-color .15s, box-shadow .15s, background .15s;
  }
  .inp::placeholder{color:#9AA6B8}
  .inp:focus{outline:0;border-color:#B9C8FF;background:#fff;box-shadow:0 0 0 4px rgba(77,107,254,.12)}
  .inp.bad{border-color:#F1B7B2;background:#FFF9F8}
  .hint{position:absolute;bottom:-19px;right:2px;left:2px;margin:0;font-size:11.5px;line-height:1.5;color:#B42318}
  .hint[hidden]{display:none}
  .gen{
    width:100%;height:52px;margin-top:10px;border:0;border-radius:13px;cursor:pointer;
    background:linear-gradient(135deg,var(--accent),var(--accent2));
    color:#fff;font-size:15px;font-weight:800;letter-spacing:.1px;
    box-shadow:0 16px 32px -16px rgba(77,107,254,.85);
    transition:transform .12s ease, box-shadow .12s ease, opacity .12s ease;
  }
  .gen:hover{transform:translateY(-1px);box-shadow:0 20px 36px -16px rgba(77,107,254,.9)}
  .gen:active{transform:translateY(0)}
  .gen[disabled]{opacity:.75;cursor:default;box-shadow:none;transform:none}
  .assist{
    position:relative;display:flex;align-items:center;justify-content:center;
    width:100%;height:46px;margin-top:16px;
    border-radius:999px;border:1px solid rgba(255,255,255,.22);
    background:linear-gradient(135deg,var(--accent),var(--accent2));
    color:#fff;font-size:14px;font-weight:800;letter-spacing:.1px;text-decoration:none;
    box-shadow:0 16px 30px -16px rgba(77,107,254,.85), inset 0 1px 0 rgba(255,255,255,.32);
    transition:transform .12s ease, box-shadow .12s ease, filter .15s ease;
  }
  .assist::after{
    content:"";position:absolute;inset:0;border-radius:999px;pointer-events:none;
    background:radial-gradient(120% 90% at 30% 0%, rgba(255,255,255,.30), rgba(255,255,255,0) 60%);
  }
  .assist:hover{transform:translateY(-1px);filter:brightness(1.03);box-shadow:0 18px 30px -14px rgba(77,107,254,.85), inset 0 1px 0 rgba(255,255,255,.45)}
  .assist:active{transform:translateY(0)}
  .result[hidden]{display:none}
  .okline{margin:0 0 8px;font-size:12.5px;font-weight:700;color:#0E7B4F;text-align:center}
  .codebox{
    display:flex;align-items:center;gap:10px;
    background:#F6F8FB;border:1px solid var(--line);border-radius:14px;
    padding:11px 12px;
  }
  .codebox code{
    flex:1 1 auto;min-width:0;
    direction:ltr;unicode-bidi:isolate;text-align:center;
    font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
    font-size:20px;font-weight:700;letter-spacing:1.4px;color:#0E1729;
    overflow-wrap:anywhere;
  }
  .copy{
    flex:0 0 auto;height:38px;padding:0 14px;border-radius:10px;cursor:pointer;
    border:1px solid #C9D6FF;background:#fff;color:#22399C;font-size:12.5px;font-weight:800;
  }
  .copy:hover{background:#EEF3FF}
  .copy.done{color:#0E7B4F;border-color:#BFE9D2;background:#F1FCF6}
  .tiny{margin:8px 0 0;font-size:11px;line-height:1.6;color:var(--muted);text-align:center}
  .limit{margin:10px 0 0;font-size:11.5px;line-height:1.6;color:#B42318;text-align:center}
  .limit[hidden]{display:none}
  .err{margin:12px 0 0;font-size:12.5px;line-height:1.7;color:#B42318;text-align:center}
  .err[hidden]{display:none}
  .foot{width:100%;max-width:430px;margin:26px auto 0;display:flex;gap:10px;justify-content:center;flex-wrap:nowrap;flex:0 0 auto}
  .foot a{
    position:relative;flex:1 1 0;min-width:0;height:46px;padding:0 16px;
    display:inline-flex;align-items:center;justify-content:center;
    border-radius:999px;border:1px solid rgba(255,255,255,.22);
    background:linear-gradient(135deg,#5B78FF,#8098FF);
    color:#fff;font-size:14px;font-weight:800;letter-spacing:.1px;text-decoration:none;
    white-space:nowrap;
    box-shadow:0 14px 26px -14px rgba(77,107,254,.75), inset 0 1px 0 rgba(255,255,255,.38);
    transition:transform .12s ease, box-shadow .12s ease, filter .15s ease;
  }
  .foot a::after{
    content:"";position:absolute;inset:0;border-radius:999px;pointer-events:none;
    background:radial-gradient(120% 90% at 30% 0%, rgba(255,255,255,.30), rgba(255,255,255,0) 60%);
  }
  .foot a:hover{transform:translateY(-1px);filter:brightness(1.03);box-shadow:0 18px 30px -14px rgba(77,107,254,.85), inset 0 1px 0 rgba(255,255,255,.45)}
  .foot a:active{transform:translateY(0)}
  @media(max-width:380px){ .foot a{font-size:13px;padding:0 12px} }
  @media(max-width:380px){
    h1{font-size:22px}
    .codebox code{font-size:19px;letter-spacing:1.2px}
  }
</style>
</head>
<body>
  <main class="wrap">
    <div class="brand">
      <img src="${BRAND_LOGO}" alt="${BRAND_NAME}" />
      <span>${BRAND_NAME}</span>
    </div>
    <section class="card">
      <h1>نظام سولي الدراسي</h1>
      <p class="sub">خد كودك وابعته للمساعد سولينا على تليجرام، وهيفتحلك الملخصات وبنك الأسئلة.</p>

      <div class="slot">
        <div class="entry" id="entry">
          <label class="lab" for="nm">اكتب اسمك</label>
          <input class="inp" id="nm" type="text" placeholder="الاسم" maxlength="40" autocomplete="name" enterkeyhint="done" />
          <p class="hint" id="hint" hidden>اكتب اسمك الأول عشان نولّد الكود.</p>
        </div>

        <div class="result" id="result" hidden>
          <p class="okline">كودك جاهز — انسخه وابعته للمساعد سولينا.</p>
          <div class="codebox">
            <code id="code"></code>
            <button class="copy" id="copy" type="button">نسخ</button>
          </div>
          <p class="tiny">الكود صالح ٢٤ ساعة ولمرة واحدة.</p>
          <p class="limit" id="limit" hidden></p>
        </div>
      </div>

      <button class="gen" id="gen" type="button">توليد كود</button>
      <a class="assist" id="assist" href="https://t.me/SulyTechbot" target="_blank" rel="noopener">الذهاب إلى المساعد مباشرة</a>

      <p class="err" id="err" hidden></p>
    </section>
  </main>

  <nav class="foot" aria-label="روابط سولي">
      <a href="https://suly.cloud" target="_blank" rel="noopener">موقع الشركة</a>
      <a href="https://api.suly.cloud" target="_blank" rel="noopener">بوابة الـ API</a>
  </nav>

<script>
(function () {
  var nm = document.getElementById('nm');
  var entry = document.getElementById('entry');
  var limit = document.getElementById('limit');
  var state = 'entry';
  var lastName = '';

  // معرّف جهاز ثابت في المتصفح: نفس الاسم على جهازين مختلفين = كودين مختلفين.
  var DID = (function () {
    try {
      var k = 'suly_did';
      var v = localStorage.getItem(k);
      if (!v) {
        v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
          : ('d' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12));
        localStorage.setItem(k, v);
      }
      return v;
    } catch (e) { return ''; }
  })();
  var hint = document.getElementById('hint');
  var gen = document.getElementById('gen');
  var result = document.getElementById('result');
  var codeEl = document.getElementById('code');
  var copy = document.getElementById('copy');
  var tiny = document.querySelector('.tiny');
  var err = document.getElementById('err');
  var busy = false;
  var PREFIX = 'SULY-';

  // أرقام عربية-هندية زي باقي الصفحة.
  function ar(v) {
    return String(v).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; });
  }

  function showErr(msg) {
    err.textContent = msg;
    err.hidden = false;
  }

  // السيرفر بيرجّع الكود، ولو جاله من غير البادئة بنضيفها في العرض عشان الشكل يبقى ثابت.
  function withPrefix(code) {
    var c = String(code || '').trim();
    return c.indexOf(PREFIX) === 0 ? c : PREFIX + c;
  }

  function fetchTimeout(url, ms) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return fetch(url, ctrl ? { signal: ctrl.signal, cache: 'no-store' } : { cache: 'no-store' })
      .then(function (r) { clearTimeout(t); return r; })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  // المسار الأساسي: راوت البوابة نفسه. مفيش جوجل ولا JSONP في المتصفح.
  function viaServer(note, ms) {
    var u = '/api/code?note=' + encodeURIComponent(note) + (DID ? '&d=' + encodeURIComponent(DID) : '');
    return fetchTimeout(u, ms).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        return { status: r.status, data: data };
      });
    });
  }

  function askOnce(note, ms) {
    return viaServer(note, ms).catch(function () { return { status: 0, data: null }; });
  }

  // محاولة، ولو فشلت محاولة تانية لوحدنا من غير ما نزعّج المستخدم.
  function ask(note) {
    return askOnce(note, 15000).catch(function (e) {
      if (e && (e.message === 'timeout' || e.message === 'network')) return askOnce(note, 15000);
      throw e;
    });
  }

  function tick(from) {
    var t = setInterval(function () {
      var s = Math.floor((Date.now() - from) / 1000);
      gen.textContent = 'بيولّد الكود… ' + ar(s) + 'ث';
    }, 250);
    return t;
  }

  if (nm) nm.addEventListener('input', function () {
    if (nm.value.trim()) { hint.hidden = true; nm.classList.remove('bad'); }
  });
  if (nm) nm.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); if (gen) gen.click(); }
  });

  if (gen) gen.addEventListener('click', function () {
    if (busy) return;
    // في حالة الكود: الزرار بيرجّع خانة الاسم بنفس الاسم اللي كتبه، ويخفي الكود.
    if (state === 'result') {
      result.hidden = true;
      entry.hidden = false;
      state = 'entry';
      gen.textContent = 'توليد كود';
      err.hidden = true;
      if (nm) nm.focus();
      return;
    }
    var name = (nm && nm.value ? nm.value : '').trim().slice(0, 40);
    if (!name) {
      hint.hidden = false;
      nm.classList.add('bad');
      nm.focus();
      return;
    }
    hint.hidden = true;
    nm.classList.remove('bad');
    err.hidden = true;
    busy = true;
    gen.disabled = true;
    lastName = name;
    var started = Date.now();
    gen.textContent = 'بيولّد الكود…';
    var timer = tick(started);

    ask(name)
      .then(function (out) {
        var data = out && out.data;
        if (data && data.code) {
          codeEl.textContent = withPrefix(data.code);
          if (data.ttl_hours) tiny.textContent = 'الكود صالح ' + ar(data.ttl_hours) + ' ساعة ولمرة واحدة.';
          limit.hidden = true;
          entry.hidden = true;
          result.hidden = false;
          state = 'result';
          gen.textContent = 'توليد كود تاني';
        } else if (data && data.error === 'limit') {
          // السقف: ٣ أكواد لكل جهاز في ٦ ساعات. بنسيب الكود اللي معاه ظاهر.
          var txt = 'وصلت للحد الأقصى من الأكواد، انتظر ٦ ساعات.';
          if (codeEl.textContent) {
            limit.textContent = txt;
            limit.hidden = false;
            entry.hidden = true;
            result.hidden = false;
            state = 'result';
            gen.textContent = 'توليد كود تاني';
          } else {
            showErr(txt);
            gen.textContent = 'توليد كود';
          }
        } else {
          var msg = (data && (data.message || data.error)) || '';
          if (!msg || msg === 'busy' || data.error === 'busy') {
            showErr('السيرفر مشغول دلوقتي. جرّب تاني بعد شوية.');
          } else {
            showErr(msg);
          }
          gen.textContent = 'توليد كود';
        }
      })
      .catch(function (e) {
        showErr(e && e.message === 'timeout'
          ? 'الطلب خد وقت أطول من المتوقع. جرّب تاني بعد شوية.'
          : 'مش قادر أوصل للسيرفر دلوقتي. جرّب تاني بعد شوية.');
        gen.textContent = 'توليد كود';
      })
      .then(function () {
        clearInterval(timer);
        busy = false;
        gen.disabled = false;
      });
  });

  if (copy) copy.addEventListener('click', function () {
    var v = codeEl.textContent || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v);
      else {
        var t = document.createElement('textarea');
        t.value = v; document.body.appendChild(t); t.select();
        document.execCommand('copy'); document.body.removeChild(t);
      }
      copy.textContent = 'اتنسخ ✓';
      copy.classList.add('done');
      setTimeout(function () { copy.textContent = 'نسخ'; copy.classList.remove('done'); }, 1800);
    } catch (e) {}
  });
})();
</script>
</body>
</html>`;
}
