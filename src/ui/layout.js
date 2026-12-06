import { escapeHtml } from "../lib/http.js";
import { APP_NAME, BRAND } from "../config.js";

const CSS = `
:root{
  --bg:#070B16; --bg2:#0B1220; --panel:#101A2D; --panel2:#0D1626;
  --line:rgba(255,255,255,.08); --line2:rgba(255,255,255,.14);
  --text:#EAF0FF; --muted:#93A0BA; --brand1:#7C5CFF; --brand2:#22D3EE;
  --ok:#34D399; --warn:#FBBF24; --bad:#F87171;
  --radius:16px;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{
  background:
    radial-gradient(1100px 600px at 85% -10%, rgba(124,92,255,.20), transparent 60%),
    radial-gradient(900px 500px at 5% 0%, rgba(34,211,238,.12), transparent 55%),
    var(--bg);
  color:var(--text);
  font-family:system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Kufi Arabic",sans-serif;
  font-size:16px; line-height:1.7; direction:rtl; text-align:right;
  min-height:100vh;
  display:flex; flex-direction:column;
}
a{color:var(--brand2);text-decoration:none}
a:hover{text-decoration:underline}
.wrap{max-width:1080px;margin:0 auto;padding:0 20px}
.topbar{position:sticky;top:0;z-index:20;backdrop-filter:blur(12px);background:rgba(7,11,22,.72);border-bottom:1px solid var(--line)}
.topbar-in{display:flex;align-items:center;gap:18px;height:64px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;color:var(--text);font-size:17px}
.brand:hover{text-decoration:none}
.mark{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,var(--brand1),var(--brand2));display:grid;place-items:center;color:#080d18;font-weight:900;font-size:17px}
.brand small{display:block;font-weight:400;color:var(--muted);font-size:11px;line-height:1;margin-top:2px}
.nav{display:flex;gap:6px;margin-inline-start:auto;flex-wrap:wrap;align-items:center}
.nav a{padding:7px 12px;border-radius:10px;color:var(--muted);font-size:14px}
.nav a:hover{background:rgba(255,255,255,.06);color:var(--text);text-decoration:none}
.nav a.on{background:rgba(124,92,255,.18);color:#CFC6FF}
main{padding:34px 0 64px;flex:1 0 auto;width:100%}
h1{font-size:30px;line-height:1.4;margin:0 0 10px;font-weight:800;letter-spacing:-.2px}
h2{font-size:20px;margin:0 0 14px;font-weight:700}
h3{font-size:16px;margin:0 0 8px;font-weight:700}
p{margin:0 0 12px}
.muted{color:var(--muted)}
.small{font-size:13px}
.center{text-align:center}
.card{background:linear-gradient(180deg,var(--panel),var(--panel2));border:1px solid var(--line);border-radius:var(--radius);padding:22px}
.card+.card{margin-top:18px}
.grid{display:grid;gap:16px}
.grid.c2{grid-template-columns:repeat(2,minmax(0,1fr))}
.grid.c3{grid-template-columns:repeat(3,minmax(0,1fr))}
.grid.c4{grid-template-columns:repeat(4,minmax(0,1fr))}
@media(max-width:820px){.grid.c2,.grid.c3,.grid.c4{grid-template-columns:1fr}.nav{gap:2px}.nav a{padding:6px 8px;font-size:13px}h1{font-size:24px}}
.stat .label{color:var(--muted);font-size:13px;margin-bottom:6px}
.stat .value{font-size:26px;font-weight:800;letter-spacing:-.5px;font-variant-numeric:tabular-nums}
.stat .hint{color:var(--muted);font-size:12px;margin-top:4px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 20px;border-radius:12px;border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--text);font:inherit;font-weight:600;cursor:pointer;transition:.15s}
.btn:hover{background:rgba(255,255,255,.09);text-decoration:none}
.btn-primary{background:linear-gradient(135deg,var(--brand1),#5B7CFF);border-color:transparent;color:#fff;box-shadow:0 8px 24px rgba(124,92,255,.28)}
.btn-primary:hover{filter:brightness(1.08)}
.btn-sm{padding:6px 12px;border-radius:9px;font-size:13px;font-weight:600}
.btn-danger{color:#FFD5D5;border-color:rgba(248,113,113,.4);background:rgba(248,113,113,.10)}
.btn-ok{color:#CFF7E6;border-color:rgba(52,211,153,.35);background:rgba(52,211,153,.10)}
form{margin:0}
label{display:block;font-size:13px;color:var(--muted);margin:14px 0 6px;font-weight:600}
input,select,textarea{width:100%;padding:11px 13px;border-radius:11px;border:1px solid var(--line2);background:rgba(255,255,255,.03);color:var(--text);font:inherit;outline:none}
input:focus,select:focus,textarea:focus{border-color:rgba(124,92,255,.7);box-shadow:0 0 0 3px rgba(124,92,255,.15)}
input::placeholder{color:#63708c}
.row{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}
.row>*{flex:1 1 140px}
.row .btn{flex:0 0 auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th{color:var(--muted);font-weight:600;text-align:right;padding:9px 10px;border-bottom:1px solid var(--line);font-size:12.5px;white-space:nowrap}
td{padding:11px 10px;border-bottom:1px solid rgba(255,255,255,.05);vertical-align:middle}
tr:last-child td{border-bottom:none}
td.num,th.num{font-variant-numeric:tabular-nums;direction:ltr;text-align:left}
.badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--line2)}
.badge.ok{color:#A7F3D0;background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.3)}
.badge.bad{color:#FECACA;background:rgba(248,113,113,.12);border-color:rgba(248,113,113,.3)}
.badge.warn{color:#FDE68A;background:rgba(251,191,36,.12);border-color:rgba(251,191,36,.3)}
.code{position:relative;background:#060A13;border:1px solid var(--line);border-radius:12px;padding:42px 16px 14px;overflow-x:auto;direction:ltr;text-align:left}
.code pre{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;line-height:1.6;color:#C9D6F5;white-space:pre}
.code .copy{position:absolute;top:8px;left:8px;background:rgba(255,255,255,.07);border:1px solid var(--line2);color:var(--muted);border-radius:8px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}
.code .copy:hover{color:var(--text)}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;direction:ltr;display:inline-block}
.flash{padding:12px 16px;border-radius:12px;margin-bottom:18px;font-size:14px;border:1px solid}
.flash.ok{background:rgba(52,211,153,.10);border-color:rgba(52,211,153,.32);color:#B8F5DC}
.flash.err{background:rgba(248,113,113,.10);border-color:rgba(248,113,113,.32);color:#FFD5D5}
.hero{padding:56px 0 30px}
.hero h1{font-size:40px;line-height:1.35}
@media(max-width:820px){.hero h1{font-size:28px}.hero{padding:30px 0 12px}}
.hero .lead{font-size:18px;color:#B9C4DA;max-width:620px}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px}
.pill{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;border:1px solid var(--line2);background:rgba(255,255,255,.03);color:var(--muted);font-size:13px}
.feature .ico{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;background:rgba(124,92,255,.16);border:1px solid rgba(124,92,255,.3);margin-bottom:12px;font-size:18px}
.footer{border-top:1px solid var(--line);padding:22px 0;color:var(--muted);font-size:13px}
.footer .wrap{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap}
.keybox{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.keybox code{flex:1 1 260px;background:#060A13;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-family:ui-monospace,monospace;font-size:13px;direction:ltr;text-align:left;overflow-x:auto;white-space:nowrap}
.bar{height:7px;border-radius:999px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:8px}
.bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--brand1),var(--brand2))}
.list-reset{list-style:none;padding:0;margin:0}
.list-reset li{padding:10px 0;border-bottom:1px solid rgba(255,255,255,.05)}
.list-reset li:last-child{border-bottom:none}
.sec-title{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap}
.sec-title h2{margin:0}
.inline-form{display:inline-flex;gap:5px;align-items:center;margin:0}
.inline-form input{width:66px;padding:5px 7px;font-size:12.5px;border-radius:8px}
.inline-form button{padding:5px 9px;font-size:12.5px;border-radius:8px;border:1px solid var(--line2);background:rgba(255,255,255,.05);color:var(--text);cursor:pointer;font-family:inherit}
.inline-form button:hover{background:rgba(255,255,255,.1)}
.actions{display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap}

.app-body{display:block}
.sidebar{position:fixed;top:0;right:0;bottom:0;width:248px;background:rgba(9,14,26,.94);border-left:1px solid var(--line);padding:16px 12px;display:flex;flex-direction:column;z-index:40;backdrop-filter:blur(12px)}
.sidebar .brand{padding:8px 10px 16px}
.snav{display:flex;flex-direction:column;gap:2px}
.snav a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;color:var(--muted);font-size:14.5px;line-height:1.2}
.snav a:hover{background:rgba(255,255,255,.05);color:var(--text);text-decoration:none}
.snav a.on{background:rgba(124,92,255,.16);color:#CFC6FF;font-weight:700}
.snav a svg{width:17px;height:17px;flex:0 0 17px;opacity:.9}
.sidebar-foot svg{width:16px;height:16px;flex:0 0 16px;opacity:.8}
.sidebar-foot a{font-size:13px}
.snav .sep{height:1px;background:var(--line);margin:10px 6px}
.sidebar-foot{margin-top:auto;border-top:1px solid var(--line);padding:12px 6px 2px;font-size:13px;color:var(--muted)}
.sidebar-foot .who{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right;margin-bottom:8px}
.app-main{margin-right:248px;min-height:100vh;display:flex;flex-direction:column}
.app-main main{padding:30px 0 64px;flex:1 0 auto;width:100%}
.mobilebar{display:none}
@media(max-width:640px){.hide-sm{display:none}}
@media(max-width:900px){
  .sidebar{transform:translateX(100%);transition:transform .18s ease;box-shadow:-24px 0 48px rgba(0,0,0,.45)}
  .sidebar.open{transform:none}
  .app-main{margin-right:0}
  .mobilebar{display:flex;align-items:center;gap:12px;height:56px;padding:0 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(7,11,22,.92);backdrop-filter:blur(12px);z-index:20}
  .mobilebar button{background:rgba(255,255,255,.05);border:1px solid var(--line2);color:var(--text);border-radius:10px;padding:5px 11px;font-size:17px;cursor:pointer;line-height:1}
  .mobilebar .t{font-weight:700}
  .scrim{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:35;display:none}
  .scrim.on{display:block}
}
`;


const SCRIPT = `
document.addEventListener('click', function (e) {
  var b = e.target.closest('.copy');
  if (!b) return;
  var text = b.getAttribute('data-copy') || '';
  var done = function () { var t = b.textContent; b.textContent = 'تم النسخ'; setTimeout(function(){ b.textContent = t; }, 1500); };
  if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, done); }
  else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (_) {} document.body.removeChild(ta); done(); }
});
`;

const ICONS = {
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
  keys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M17 12v4M20 12v3"/></svg>',
  usage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  playground: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a8 8 0 0 1-8 8H8l-4 3v-5.5A8 8 0 0 1 13 4a8 8 0 0 1 8 8z"/><path d="M9 11h8M9 15h5"/></svg>',
  docs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg>',
  account: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>',
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l8 4v6c0 4.5-3.2 7.4-8 8-4.8-.6-8-3.5-8-8V7z"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 12H4M8 8l-4 4 4 4M14 4h5v16h-5"/></svg>',
};

export function shell({ title, user = null, active = "", body, showNav = true }) {
  if (user && showNav) return appShell({ title, user, active, body });
  return pageShell({ title, user: null, active, body, showNav });
}

const NAV = [
  ["/dashboard", "لوحتي", "dashboard", "dashboard"],
  ["/playground", "تجربة النماذج", "playground", "playground"],
  ["/keys", "المفاتيح", "keys", "keys"],
  ["/usage", "الاستخدام", "usage", "usage"],
  ["/docs", "التوثيق", "docs", "docs"],
  ["/account", "الحساب", "account", "account"],
];

function appShell({ title, user, active, body }) {
  const items = NAV.map(
    ([href, label, key, icon]) =>
      `<a href="${href}" class="${active === key ? "on" : ""}">${ICONS[icon]}<span>${label}</span></a>`
  ).join("");
  const adminLink =
    user.role === "admin"
      ? `<div class="sep"></div><a href="/admin" class="${active === "admin" ? "on" : ""}">${ICONS.admin}<span>لوحة التحكم</span></a>`
      : "";
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(APP_NAME)}</title>
<meta name="theme-color" content="#070B16">
<style>${CSS}</style>
</head>
<body class="app-body">
<aside class="sidebar" id="sidebar">
  <a class="brand" href="/dashboard"><span class="mark">S</span><span>${escapeHtml(APP_NAME)}<small>${escapeHtml(BRAND)}</small></span></a>
  <nav class="snav">${items}${adminLink}</nav>
  <div class="sidebar-foot">
    <span class="who">${escapeHtml(user.email)}</span>
    <a href="/logout" style="display:flex;align-items:center;gap:8px;color:var(--muted)">${ICONS.logout}<span>خروج</span></a>
  </div>
</aside>
<div class="scrim" id="scrim"></div>
<div class="app-main">
  <header class="mobilebar">
    <button id="sideToggle" aria-label="القائمة">☰</button>
    <span class="t">${escapeHtml(APP_NAME)}</span>
  </header>
  <main><div class="wrap">${body}</div></main>
</div>
<script>${SCRIPT}</script>
<script>
(function(){
  var sb=document.getElementById("sidebar"),sc=document.getElementById("scrim"),tg=document.getElementById("sideToggle");
  function close(){sb.classList.remove("open");sc.classList.remove("on");}
  if(tg)tg.addEventListener("click",function(){sb.classList.toggle("open");sc.classList.toggle("on");});
  if(sc)sc.addEventListener("click",close);
})();
</script>
</body></html>`;
}

function pageShell({ title, user = null, active = "", body, showNav = true }) {
  const navItems = user
    ? [
        ["/dashboard", "لوحتي", "dashboard"],
        ["/usage", "الاستخدام", "usage"],
        ["/docs", "التوثيق", "docs"],
        ...(user.role === "admin" ? [["/admin", "الأدمن", "admin"]] : []),
      ]
    : [
        ["/docs", "التوثيق", "docs"],
        ["/login", "دخول", "login"],
      ];
  const nav = showNav
    ? `<nav class="nav">${navItems
        .map(([href, label, key]) => `<a href="${href}" class="${active === key ? "on" : ""}">${label}</a>`)
        .join("")}${user ? `<a href="/logout">خروج</a>` : ""}</nav>`
    : "";
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(APP_NAME)}</title>
<meta name="theme-color" content="#070B16">
<style>${CSS}</style>
</head>
<body>
<header class="topbar"><div class="wrap topbar-in">
  <a class="brand" href="/"><span class="mark">S</span><span>${escapeHtml(APP_NAME)}<small>${escapeHtml(BRAND)}</small></span></a>
  ${nav}
</div></header>
<main><div class="wrap">${body}</div></main>
<footer class="footer"><div class="wrap"><span>${escapeHtml(BRAND)}</span><span>${escapeHtml(APP_NAME)} — المرحلة الأولى</span></div></footer>
<script>${SCRIPT}</script>
</body></html>`;
}

export function flashFromUrl(url) {
  const ok = url.searchParams.get("ok");
  const err = url.searchParams.get("err");
  if (ok) return `<div class="flash ok">${escapeHtml(ok)}</div>`;
  if (err) return `<div class="flash err">${escapeHtml(err)}</div>`;
  return "";
}

export function codeBlock(code, label = "نسخ") {
  return `<div class="code"><button class="copy" data-copy="${escapeHtml(code)}">${label}</button><pre>${escapeHtml(code)}</pre></div>`;
}
