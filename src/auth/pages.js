// صفحة الدخول/إنشاء الحساب — كل الـ auth في مكان واحد عشان يسهل استبداله لاحقًا.
import { escapeHtml } from "../lib/http.js";
import { APP_NAME, BRAND } from "../config.js";
import { helpCss, helpBubble } from "../ui/help.js";
import { brandCss, brandHead, brandMark } from "../ui/brand.js";

const G_LOGO = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

const EYE = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;

const STYLE = `<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:"Tajawal","Inter","Segoe UI",system-ui,-apple-system,sans-serif;background:#F6F8FE;color:#1B2334}
  .auth-page{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:40px 18px;
    background:
      radial-gradient(820px 480px at 50% 0%, rgba(77,107,254,.20), rgba(77,107,254,0) 62%),
      radial-gradient(620px 420px at 88% 96%, rgba(77,107,254,.10), rgba(77,107,254,0) 66%),
      #F6F8FE;}
  .auth-card{width:100%;max-width:470px;background:#fff;border:1px solid #E3E7F2;border-radius:22px;padding:32px 34px 26px;
    box-shadow:0 2px 4px rgba(27,35,52,.04), 0 26px 60px -30px rgba(27,35,52,.35)}
  .auth-logo{width:58px;height:58px;margin:0 auto 16px;padding:4px;background:#fff;border:1px solid #E3E7F2;border-radius:16px}
  .auth-logo img{width:100%;height:100%;display:block;object-fit:contain;border-radius:12px}
  .auth-h{margin:0 0 22px;text-align:center;font-size:30px;line-height:1.25;font-weight:900;letter-spacing:-.4px;color:#1B2334}
  .auth-card label{display:block;font-size:13.5px;font-weight:600;color:#4A5468;margin:14px 0 7px}
  .auth-in{width:100%;height:46px;padding:0 14px;border:1px solid #D9DFEF;border-radius:10px;background:#fff;
    color:#1B2334;font-size:15px;font-family:inherit;outline:none;transition:border-color .15s, box-shadow .15s}
  .auth-in::placeholder{color:#9aa0ae}
  .auth-in:focus{border-color:#4D6BFE;box-shadow:0 0 0 3px rgba(77,107,254,.16)}
  .pw{position:relative}
  .pw .auth-in{padding-left:46px}
  .eye{position:absolute;left:8px;top:50%;transform:translateY(-50%);width:32px;height:32px;display:flex;align-items:center;
    justify-content:center;border:0;background:transparent;color:#5F6571;cursor:pointer;border-radius:8px}
  .eye:hover{color:#1B2334;background:#F1F5FD}
  .auth-btn{width:100%;height:47px;margin-top:22px;border:0;border-radius:10px;cursor:pointer;font-family:inherit;
    font-size:15.5px;font-weight:700;color:#fff;background:linear-gradient(90deg,#3B56D9 0%,#4D6BFE 100%);
    box-shadow:0 10px 24px -10px rgba(77,107,254,.75);transition:transform .12s, box-shadow .15s}
  .auth-btn:hover{filter:brightness(1.05);box-shadow:0 12px 26px -10px rgba(77,107,254,.85)}
  .auth-btn:active{transform:translateY(1px)}
  .auth-div{display:flex;align-items:center;gap:14px;margin:20px 0;color:#5F6571;font-size:13.5px;white-space:nowrap}
  .auth-div:before,.auth-div:after{content:"";flex:1;height:1px;background:#E3E7F2}
  .auth-google{display:flex;align-items:center;justify-content:center;gap:10px;height:47px;border:1px solid #D9DFEF;
    border-radius:10px;background:#fff;color:#1B2334;font-size:15px;font-weight:600;text-decoration:none;
    transition:background .15s, border-color .15s}
  .auth-google:hover{background:#F3F6FE;border-color:#C6D2EE}
  .auth-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:24px;font-size:13.5px;color:#5F6571}
  .auth-foot a{color:#3B56D9;text-decoration:none;font-weight:600}
  .auth-foot a:hover{text-decoration:underline}
  .auth-foot .muted{color:#5F6571}
  .auth-err{background:#fef3f2;border:1px solid #fbd6d2;color:#b42318;font-size:13.5px;padding:10px 12px;border-radius:9px;margin:0 0 6px}
  .auth-note{font-size:12.5px;color:#5F6571;margin:16px 0 0;text-align:center;line-height:1.7}
  .auth-note a{color:#3B56D9;text-decoration:none;font-weight:600}
  .invite-link{display:inline-block;margin:12px 0 0;font-size:12.5px;color:#3B56D9;text-decoration:none;font-weight:600;cursor:pointer}
  .invite-link:hover{text-decoration:underline}
  .auth-brandline{margin:22px 0 0;text-align:center;font-size:12.5px;color:#5F6571}
  .auth-brandline b{color:#1B2334;font-weight:700}
  @media(max-width:520px){
    .auth-page{padding:24px 14px}
    .auth-card{padding:26px 20px 20px;border-radius:18px}
    .auth-h{font-size:26px}
    .auth-foot{flex-direction:column;align-items:flex-start;gap:8px}
  }
</style>`;

function doc(title, body) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(APP_NAME)}</title>
<meta name="theme-color" content="#F6F8FE">
${brandHead()}
${STYLE}<style>${helpCss()}${brandCss()}</style>
</head>
<body class="brand-suly">
${body}
${helpBubble()}
</body>
</html>`;
}

function pwField(id, label, autocomplete) {
  return `<label for="${id}">${label}</label>
      <div class="pw">
        <input class="auth-in" id="${id}" name="password" type="password" autocomplete="${autocomplete}" required>
        <button class="eye" type="button" data-eye="${id}" aria-label="إظهار كلمة المرور">${EYE}</button>
      </div>`;
}

const EYE_JS = `<script>
(function(){
  document.querySelectorAll("[data-eye]").forEach(function(btn){
    btn.addEventListener("click", function(){
      var f=document.getElementById(btn.getAttribute("data-eye"));
      var show=f.type==="password";
      f.type=show?"text":"password";
      btn.setAttribute("aria-label", show?"إخفاء كلمة المرور":"إظهار كلمة المرور");
      btn.style.color=show?"#4D6BFE":"#5F6571";
    });
  });
})();
</script>`;

export function authPage({ mode = "login", google = false, open = false, code = "", error = "", values = {} } = {}) {
  const isSignup = mode === "signup";
  const inviteKnown = Boolean(code);
  const err = error ? `<div class="auth-err">${escapeHtml(error)}</div>` : "";

  const inviteField = open
    ? ""
    : inviteKnown
    ? `<input type="hidden" name="invite" value="${escapeHtml(code)}">`
    : `<a class="invite-link" id="show-invite">عندي كود دعوة</a>
       <div id="invite-wrap" style="display:none">
         <label for="invite">كود الدعوة</label>
         <input class="auth-in" id="invite" name="invite" placeholder="ABCD2345" dir="ltr" style="text-align:left">
       </div>`;

  const loginForm = `
    <form method="post" action="/login" id="form-login" style="display:${isSignup ? "none" : "block"}">
      ${err}
      <label for="l-email">البريد الإلكتروني</label>
      <input class="auth-in" id="l-email" name="email" type="email" placeholder="you@example.com" value="${escapeHtml(values.email || "")}" autocomplete="email" required>
      ${pwField("l-password", "كلمة المرور", "current-password")}
      <button class="auth-btn" type="submit">متابعة</button>
    </form>`;

  const signupForm = `
    <form method="post" action="/signup" id="form-signup" style="display:${isSignup ? "block" : "none"}">
      ${err}
      <label for="s-name">الاسم</label>
      <input class="auth-in" id="s-name" name="name" placeholder="اسمك" value="${escapeHtml(values.name || "")}" autocomplete="name">
      <label for="s-email">البريد الإلكتروني</label>
      <input class="auth-in" id="s-email" name="email" type="email" placeholder="you@example.com" value="${escapeHtml(values.email || "")}" autocomplete="email" required>
      ${pwField("s-password", "كلمة المرور", "new-password")}
      ${inviteField}
      <button class="auth-btn" type="submit">متابعة</button>
    </form>`;

  const googleBtn = google
    ? `<div class="auth-div">أو سجل بجوجل</div>
       <a class="auth-google" href="/auth/google/start?mode=${isSignup ? "signup" : "login"}${code ? `&code=${encodeURIComponent(code)}` : ""}">${G_LOGO}<span>متابعة بجوجل</span></a>`
    : "";

  const footLogin = `<a href="/forgot">نسيت كلمة السر؟</a>
    <span class="muted">ليس لديك حساب؟ <a href="#" id="toggle">إنشاء حساب</a></span>`;
  const footSignup = `<a href="/forgot">نسيت كلمة السر؟</a>
    <span class="muted">لديك حساب؟ <a href="#" id="toggle">دخول</a></span>`;

  const body = `
<div class="auth-page">
  <div>
    <div class="auth-card" id="authbox" data-mode="${isSignup ? "signup" : "login"}">
      <div class="auth-logo">${brandMark()}</div>
      <h1 class="auth-h" id="auth-h">${isSignup ? "مرحبًا بك" : "مرحبًا بعودتك"}</h1>
      ${loginForm}
      ${signupForm}
      ${googleBtn}
      <div class="auth-foot" id="foot-login" style="display:${isSignup ? "none" : "flex"}">${footLogin}</div>
      <div class="auth-foot" id="foot-signup" style="display:${isSignup ? "flex" : "none"}">${footSignup}</div>
    </div>
    <p class="auth-brandline"><b>${escapeHtml(APP_NAME)}</b> — ${escapeHtml(BRAND)}</p>
  </div>
</div>
${EYE_JS}
<script>
(function () {
  var box = document.getElementById("authbox");
  var toggle = document.getElementById("toggle");
  var head = document.getElementById("auth-h");
  var fl = document.getElementById("form-login");
  var fs = document.getElementById("form-signup");
  var ftl = document.getElementById("foot-login");
  var fts = document.getElementById("foot-signup");
  function setMode(m) {
    box.setAttribute("data-mode", m);
    var login = m === "login";
    fl.style.display = login ? "block" : "none";
    fs.style.display = login ? "none" : "block";
    ftl.style.display = login ? "flex" : "none";
    fts.style.display = login ? "none" : "flex";
    head.textContent = login ? "مرحبًا بعودتك" : "مرحبًا بك";
    document.getElementById("toggle").setAttribute("href", "#");
    var f = document.getElementById(login ? "l-email" : "s-name");
    if (f) f.focus();
  }
  setMode(box.getAttribute("data-mode") || "login");
  document.querySelectorAll("#toggle").forEach(function (t) {
    t.addEventListener("click", function (e) {
      e.preventDefault();
      setMode(box.getAttribute("data-mode") === "login" ? "signup" : "login");
    });
  });
  var show = document.getElementById("show-invite");
  if (show) show.addEventListener("click", function (e) {
    e.preventDefault();
    document.getElementById("invite-wrap").style.display = "block";
    show.style.display = "none";
    document.getElementById("invite").focus();
  });
})();
</script>`;
  return doc("تسجيل الدخول", body);
}

export function forgotPage() {
  const body = `
<div class="auth-page">
  <div>
    <div class="auth-card">
      <div class="auth-logo">${brandMark()}</div>
      <h1 class="auth-h">استعادة كلمة السر</h1>
      <p style="margin:0;font-size:14.5px;line-height:1.9;color:#4A5468">
        استعادة كلمة السر بتتم عن طريق فريق الدعم. ابعت رسالة من بريد حسابك إلى
        <a href="mailto:support@suly.cloud?subject=${encodeURIComponent("استعادة كلمة السر")}" style="color:#3B56D9;font-weight:600;text-decoration:none" dir="ltr">support@suly.cloud</a>
        واكتب فيها بريد الحساب، وهنبعتلك كلمة سر مؤقتة تقدر تغيّرها بعد الدخول.
      </p>
      <a class="auth-btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none;margin-top:24px"
         href="mailto:support@suly.cloud?subject=${encodeURIComponent("استعادة كلمة السر")}">مراسلة الدعم</a>
      <p class="auth-note">مش لاقي بريدك؟ راجع إنك بتكتب نفس البريد اللي سجلت بيه.<br><a href="/login">رجوع لتسجيل الدخول</a></p>
    </div>
    <p class="auth-brandline"><b>${escapeHtml(APP_NAME)}</b> — ${escapeHtml(BRAND)}</p>
  </div>
</div>`;
  return doc("استعادة كلمة السر", body);
}
