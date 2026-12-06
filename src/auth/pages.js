// صفحة الدخول/إنشاء الحساب — كل الـ auth في مكان واحد عشان يسهل استبداله لاحقًا.
import { shell } from "../ui/layout.js";
import { escapeHtml } from "../lib/http.js";
import { APP_NAME } from "../config.js";

const STYLE = `<style>
  .auth-wrap{max-width:400px;margin:26px auto 0}
  .auth-card{background:var(--panel,#101A2D);border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:22px}
  .auth-brand{display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:16px;font-weight:800;font-size:18px}
  .auth-card label{display:block;font-size:12px;margin:10px 0 4px;color:rgba(255,255,255,.62)}
  .auth-card input{width:100%}
  .auth-card .btn{width:100%;text-align:center;display:block}
  .or-divider{display:flex;align-items:center;gap:10px;margin:14px 0;color:rgba(255,255,255,.35);font-size:12px}
  .or-divider:before,.or-divider:after{content:"";flex:1;height:1px;background:rgba(255,255,255,.09)}
  .auth-switch{text-align:center;font-size:13px;margin:12px 0 0;color:rgba(255,255,255,.55)}
  .auth-switch a{color:#A78BFA;text-decoration:none}
  .auth-hint{font-size:12px;margin:8px 0 0;color:rgba(255,255,255,.5);text-align:center}
  .auth-hint a{color:#A78BFA;text-decoration:none}
</style>`;

export function authPage({ mode = "login", google = false, open = false, code = "", error = "", values = {} } = {}) {
  const isSignup = mode === "signup";
  const inviteKnown = Boolean(code);
  const err = error ? `<div class="flash err" style="margin-bottom:12px">${escapeHtml(error)}</div>` : "";
  const googleBtn = google
    ? `<a class="btn btn-primary" href="/auth/google/start?mode=${isSignup ? "signup" : "login"}${code ? `&code=${encodeURIComponent(code)}` : ""}">${isSignup ? "إنشاء حساب بجوجل" : "تسجيل الدخول بجوجل"}</a>
       <div class="or-divider"><span>أو</span></div>`
    : "";
  const inviteField = open
    ? ""
    : inviteKnown
    ? `<input type="hidden" name="invite" value="${escapeHtml(code)}">`
    : `<div id="invite-wrap" style="display:none">
         <label for="invite">كود الدعوة</label>
         <input id="invite" name="invite" placeholder="ABCD2345" dir="ltr" style="text-align:left">
       </div>
       <p class="auth-hint" id="invite-hint">محتاج كود دعوة؟ <a href="#" id="show-invite">عندي كود دعوة</a></p>`;

  const loginForm = `
    <form method="post" action="/login" id="form-login" style="display:${isSignup ? "none" : "block"}">
      ${err}
      <label for="l-email">البريد الإلكتروني</label>
      <input id="l-email" name="email" type="email" value="${escapeHtml(values.email || "")}" autocomplete="email" required>
      <label for="l-password">كلمة المرور</label>
      <input id="l-password" name="password" type="password" autocomplete="current-password" required>
      <div style="margin-top:16px"><button class="btn btn-primary" type="submit">تسجيل الدخول</button></div>
    </form>`;

  const signupForm = `
    <form method="post" action="/signup" id="form-signup" style="display:${isSignup ? "block" : "none"}">
      ${err}
      <label for="s-name">الاسم</label>
      <input id="s-name" name="name" value="${escapeHtml(values.name || "")}" autocomplete="name">
      <label for="s-email">البريد الإلكتروني</label>
      <input id="s-email" name="email" type="email" value="${escapeHtml(values.email || "")}" autocomplete="email" required>
      <label for="s-password">كلمة المرور</label>
      <input id="s-password" name="password" type="password" autocomplete="new-password" required>
      ${inviteField}
      <div style="margin-top:16px"><button class="btn btn-primary" type="submit">إنشاء حساب</button></div>
    </form>`;

  const body = `
  ${STYLE}
  <div class="auth-wrap">
    <div class="auth-card" id="authbox" data-mode="${isSignup ? "signup" : "login"}">
      <div class="auth-brand"><span>${escapeHtml(APP_NAME)}</span></div>
      ${googleBtn}
      ${loginForm}
      ${signupForm}
    </div>
    <p class="auth-switch"><span id="switch-hint">${isSignup ? "عندك حساب؟ " : "ماعندكش حساب؟ "}</span><a href="#" id="toggle">${isSignup ? "دخول" : "إنشاء حساب"}</a></p>
  </div>
  <script>
    (function () {
      var box = document.getElementById("authbox");
      var toggle = document.getElementById("toggle");
      var hint = document.getElementById("switch-hint");
      var fl = document.getElementById("form-login");
      var fs = document.getElementById("form-signup");
      function setMode(m) {
        box.setAttribute("data-mode", m);
        fl.style.display = m === "login" ? "block" : "none";
        fs.style.display = m === "signup" ? "block" : "none";
        toggle.textContent = m === "login" ? "إنشاء حساب" : "دخول";
        hint.textContent = m === "login" ? "ماعندكش حساب؟ " : "عندك حساب؟ ";
        var f = document.getElementById(m === "login" ? "l-email" : "s-name");
        if (f) f.focus();
      }
      setMode(box.getAttribute("data-mode") || "login");
      toggle.addEventListener("click", function (e) {
        e.preventDefault();
        setMode(box.getAttribute("data-mode") === "login" ? "signup" : "login");
      });
      var show = document.getElementById("show-invite");
      if (show) show.addEventListener("click", function (e) {
        e.preventDefault();
        document.getElementById("invite-wrap").style.display = "block";
        document.getElementById("invite-hint").style.display = "none";
        document.getElementById("invite").focus();
      });
    })();
  </script>`;
  return shell({ title: "تسجيل الدخول", body, active: "login", showNav: true });
}
