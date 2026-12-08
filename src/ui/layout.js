import { escapeHtml } from "../lib/http.js";
import { APP_NAME, BRAND } from "../config.js";
import { helpCss, helpBubble } from "./help.js";
import { brandCss, brandHead, brandIcons, brandMark } from "./brand.js";
import { NOTIF_KINDS, notifTarget } from "../lib/notif.js";
import { fmtWhenSeconds } from "../lib/money.js";
import { pageSeo, organizationLd, websiteLd, SITE } from "../lib/seo.js";

// روابط الصفحات القانونية في الفوتر (نفس ترتيب الصفحات المعتمد).
const LEGAL_FOOTER_LINKS = [
  { href: "https://suly.cloud/", label: "شركة سولي تكنولوجي — suly.cloud", external: true },
  { href: "/terms", label: "شروط الاستخدام" },
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/refunds", label: "سياسة الشحن والاسترداد" },
  { href: "/acceptable-use", label: "سياسة الاستخدام المقبول" },
  { href: "/security", label: "الأمان" },
];
import { fmtEgpAuto } from "../lib/money.js";

const CSS = `
:root{
  --bg:#07080B; --bg2:#0A0C11; --panel:#0D1016; --panel2:#0B0E13;
  --line:rgba(255,255,255,.07); --line2:rgba(255,255,255,.13);
  --text:#EDF1F7; --muted:#8A93A3; --accent:#7C5CFF; --accent-ink:#FFFFFF; --accent-soft:rgba(124,92,255,.14); --accent-line:rgba(124,92,255,.30);
  --ok:#34D399; --warn:#F5B942; --bad:#F26D6D;
  --radius:14px;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{
  background:var(--bg); color:var(--text);
  font-family:system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Kufi Arabic",sans-serif;
  font-size:16px; line-height:1.6; direction:rtl; text-align:right; min-height:100vh;
  display:flex; flex-direction:column;
}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:none;opacity:.9}
.wrap{max-width:1060px;margin:0 auto;padding:0 16px}
.topbar{position:sticky;top:0;z-index:20;background:rgba(7,8,11,.92);border-bottom:1px solid var(--line);backdrop-filter:blur(10px)}
.topbar-in{display:flex;align-items:center;gap:14px;height:58px}
.brand{display:flex;align-items:center;gap:9px;font-weight:800;color:var(--text);font-size:16px}
.mark{width:30px;height:30px;border-radius:9px;background:var(--accent);display:grid;place-items:center;color:var(--accent-ink);font-weight:900;font-size:15px}
.brand small{display:block;font-weight:500;color:var(--muted);font-size:10.5px;line-height:1;margin-top:2px}
.nav{display:flex;gap:4px;margin-inline-start:auto;flex-wrap:wrap;align-items:center}
.nav a{padding:6px 11px;border-radius:9px;color:var(--muted);font-size:13.5px}
.nav a:hover{background:rgba(255,255,255,.05);color:var(--text)}
.nav a.on{background:var(--accent-soft);color:var(--accent)}
main{padding:22px 0 24px;flex:1 0 auto;width:100%}
h1{font-size:26px;line-height:1.35;margin:0 0 6px;font-weight:800;letter-spacing:-.2px}
h2{font-size:17px;margin:0 0 10px;font-weight:700}
h3{font-size:15px;margin:0 0 6px;font-weight:700}
p{margin:0 0 10px}
.muted{color:var(--muted)}
.small{font-size:13.5px}
.center{text-align:center}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px}
.card+.card{margin-top:12px}
/* الفراغ في الـgrid بييجي من gap بس — مفيش margin مضاعف جوه أي grid */
.grid>.card,.grid>.mcard3,.grid>.dtile,.grid>.btile,.grid>.kcard,.mgrid>.card,.pg-side>.card,.dtiles>.card,.btiles>.card{margin-top:0}
.grid{display:grid;gap:12px;align-items:start}
.grid.c2{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
.grid.c3{grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}
.grid.c4{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
@media(max-width:820px){.grid.c2,.grid.c3,.grid.c4{grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}h1{font-size:24px}}
.stat{display:flex;align-items:center;gap:12px}
.stat .body{min-width:0}
.stat .ico{width:38px;height:38px;flex:0 0 38px;border-radius:10px;display:grid;place-items:center;background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent)}
.stat .ico svg{width:18px;height:18px}
.stat .body{min-width:0}
.stat .label{color:var(--muted);font-size:13.5px;margin-bottom:2px}
.chart{display:flex;align-items:flex-end;gap:10px;height:150px;margin-top:10px}
.chart .col{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;height:100%;background:rgba(255,255,255,.03);border-radius:10px;padding:6px 4px}
.chart .col .fill{width:100%;background:linear-gradient(180deg,var(--accent),rgba(124,92,255,.45));border-radius:8px 8px 3px 3px;min-height:4px}
.stat .value{font-size:22px;font-weight:800;letter-spacing:-.4px;font-variant-numeric:tabular-nums;direction:ltr;text-align:right;white-space:nowrap}
.stat .hint{color:var(--muted);font-size:12.5px;margin-top:2px}
.stats4{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:900px){.stats4{grid-template-columns:repeat(4,minmax(0,1fr))}}
.stats4>.card{margin-top:0}
.stats4 .stat{flex-direction:column;align-items:stretch;gap:0}
.stats4 .stat .label{font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stats4 .stat .value{font-size:20px}
.stats4 .stat .hint{font-size:11.5px;line-height:1.45}
.pager{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;margin-top:14px}
.pager .pinfo{font-size:12.5px;color:var(--muted)}
.pager a[aria-disabled="true"]{opacity:.4;pointer-events:none}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:9px 16px;border-radius:10px;border:1px solid var(--line2);background:rgba(255,255,255,.03);color:var(--text);font:inherit;font-size:15px;font-weight:600;cursor:pointer;transition:.15s}
.btn:hover{background:rgba(255,255,255,.07)}
.btn-primary{background:linear-gradient(135deg,#7C5CFF,#5B7CFF);border-color:transparent;color:#fff;font-weight:700;box-shadow:0 6px 18px rgba(124,92,255,.25)}
.btn-primary:hover{filter:brightness(1.08)}
.btn-sm{padding:6px 12px;border-radius:9px;font-size:13.5px;font-weight:600}
.btn-danger{color:#FFD5D5;border-color:rgba(248,113,113,.4);background:rgba(248,113,113,.10)}
.btn[disabled]{opacity:.45;cursor:not-allowed}
.btn-ok{color:#CFF7E6;border-color:rgba(52,211,153,.35);background:rgba(52,211,153,.10)}
form{margin:0}
label{display:block;font-size:12.5px;color:var(--muted);margin:12px 0 5px;font-weight:600}
input,select,textarea{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--line2);background:#0A0D12;color:var(--text);font:inherit;font-size:15px;outline:none}
input:focus,select:focus,textarea:focus{border-color:rgba(124,92,255,.7);box-shadow:0 0 0 3px var(--accent-soft)}
input::placeholder,textarea::placeholder{color:#5C6575}
.row{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}
.row>*{flex:1 1 140px}
.row .btn{flex:0 0 auto}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th{color:var(--muted);font-weight:600;text-align:right;padding:9px 10px;border-bottom:1px solid var(--line);font-size:13px;white-space:nowrap}
td{padding:10px;border-bottom:1px solid rgba(255,255,255,.045);vertical-align:middle;font-size:14.5px}
tr:last-child td{border-bottom:none}
td.num,th.num{font-variant-numeric:tabular-nums;direction:ltr;text-align:left}
.badge{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:8px;font-size:11.5px;font-weight:700;border:1px solid var(--line2);color:var(--muted)}
.badge.ok{color:#8FF0C8;background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.25)}
.badge.bad{color:#FFBDBD;background:rgba(242,109,109,.12);border-color:rgba(242,109,109,.25)}
.badge.warn{color:#FBD98A;background:rgba(245,185,66,.12);border-color:rgba(245,185,66,.25)}
.badge.accent{color:var(--accent);background:var(--accent-soft);border-color:var(--accent-line)}
.tblwrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.tblwrap>table{min-width:560px}
.tbl-models td:nth-child(3),.tbl-models th:nth-child(3){min-width:200px}
@media(max-width:768px){
  .code{max-width:100%}
  .card{max-width:100%}
  .content,main{max-width:100%;overflow-x:hidden}
  /* أهداف اللمس ٤٤px على الموبايل والتابلت */
  .btn,.btn-sm,.kbtn,.mchip,.copy,.inline-form button{min-height:44px}
  input,select,textarea{min-height:44px;font-size:16px}
  .snav a{min-height:44px}
  .mobilebar button,.menubtn{min-height:44px;min-width:44px}
  .tblwrap>table{min-width:520px}
  .cfrow{flex-wrap:wrap}
  .cfinput{flex:1 1 100%}
  .cfbtn{flex:1 1 100%;justify-content:center}
}
.code{position:relative;background:#06080C;border:1px solid var(--line);border-radius:12px;padding:38px 14px 12px;overflow-x:auto;direction:ltr;text-align:left}
.code pre{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.65;color:#C7D2E0;white-space:pre}
.code .copy{position:absolute;top:7px;left:7px;background:rgba(255,255,255,.06);border:1px solid var(--line2);color:var(--muted);border-radius:7px;padding:3px 9px;font:inherit;font-size:11.5px;cursor:pointer}
.code .copy:hover{color:var(--text)}
/* زرار النسخ ٤٤px على الموبايل لازم يقعد فوق سطر الكود من غير ما يغطيه */
@media(max-width:768px){.code{padding-top:64px}}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;direction:ltr;display:inline-block}
.flash{padding:10px 14px;border-radius:11px;margin-bottom:12px;font-size:13.5px;border:1px solid}
.flash.ok{background:rgba(52,211,153,.09);border-color:rgba(52,211,153,.28);color:#B8F5DC}
.flash.err{background:rgba(242,109,109,.09);border-color:rgba(242,109,109,.28);color:#FFD5D5}
.hero{padding:40px 0 18px}
.hero h1{font-size:34px;line-height:1.3}
@media(max-width:820px){.hero h1{font-size:25px}.hero{padding:22px 0 8px}}
.hero .lead{font-size:16px;color:#A9B3C3;max-width:560px}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
.pill{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:8px;border:1px solid var(--line2);background:rgba(255,255,255,.03);color:var(--muted);font-size:12px}
svg{max-width:100%;height:auto}
.feature .ico{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;background:var(--accent-soft);border:1px solid var(--accent-line);margin-bottom:10px;font-size:16px}
.footer{border-top:1px solid var(--line);padding:16px 0 28px;color:var(--muted);font-size:13.5px}
.footer-legal{flex-direction:column;align-items:center;gap:12px;text-align:center}
.footer-links{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
.footer-links a{color:var(--muted);text-decoration:none}
.footer-links a:hover{color:var(--accent)}
.footer .wrap{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}
.app-main .footer{padding:18px 22px 18px;border-top:1px solid var(--line)}
.keybox{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.keybox code{flex:1 1 240px;background:#06080C;border:1px solid var(--line);border-radius:9px;padding:9px 11px;font-family:ui-monospace,monospace;font-size:12.5px;direction:ltr;text-align:left;overflow-x:auto;white-space:nowrap}
.bar{height:6px;border-radius:999px;background:rgba(255,255,255,.06);overflow:hidden;margin-top:7px}
.bar>i{display:block;height:100%;background:linear-gradient(90deg,#7C5CFF,#5B7CFF)}
.list-reset{list-style:none;padding:0;margin:0}
.list-reset li{padding:9px 0;border-bottom:1px solid rgba(255,255,255,.045)}
.list-reset li:last-child{border-bottom:none}
.sec-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap}
.sec-title h2{margin:0}
.inline-form{display:inline-flex;gap:5px;align-items:center;margin:0}
.inline-form input{width:64px;padding:5px 7px;font-size:12px;border-radius:7px}
.inline-form button{padding:5px 9px;font-size:12px;border-radius:7px;border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--text);cursor:pointer;font-family:inherit}
.actions{display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.tabs a,.tabs button{padding:5px 12px;border-radius:8px;border:1px solid var(--line2);background:rgba(255,255,255,.03);color:var(--muted);font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit}
.tabs .on{background:var(--accent-soft);border-color:rgba(43,217,240,.3);color:var(--accent)}
.chart-card{margin-top:18px}
.chart{display:flex;align-items:flex-end;gap:10px;height:150px;margin-top:16px;direction:ltr}
.chart .col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;height:100%}
.chart .col i{display:block;width:100%;max-width:44px;border-radius:7px 7px 3px 3px;background:linear-gradient(180deg,var(--accent),rgba(124,92,255,.25));min-height:4px}
.chart .col .d{font-size:12px;color:var(--muted);direction:ltr}
.chart .col .v{font-size:11.5px;color:var(--muted);direction:ltr;min-height:13px}
.keycard{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:14px}
.keycard+.keycard{margin-top:10px}
.keycard .top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.keycard .name{font-weight:800;font-size:15px}
.keycard .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin:10px 0 6px}
.keycard .meta div{display:flex;justify-content:space-between;gap:8px;font-size:12.5px}
.keycard .meta .k{color:var(--muted)}
.keycard .foot{display:flex;gap:8px;justify-content:flex-start;margin-top:12px;flex-wrap:wrap}
.keycard .foot form{display:flex;gap:6px;align-items:center}
.keycard .foot input{height:34px;width:170px;font-size:12.5px;padding:0 10px}
.chat{display:flex;flex-direction:column;gap:10px;min-height:280px}
.msg{padding:10px 12px;border-radius:11px;font-size:14px;max-width:88%;white-space:pre-wrap}
.msg.user{background:var(--accent-soft);border:1px solid var(--accent-line);align-self:flex-start}
.msg.bot{background:var(--panel);border:1px solid var(--line);align-self:flex-end}
.chat-empty{display:grid;place-items:center;color:var(--muted);text-align:center;padding:34px 10px;font-size:13.5px}
.app-body{display:block}
.sidebar{position:fixed;top:0;right:0;bottom:0;width:264px;background:#080A0E;border-left:1px solid var(--line);padding:14px 12px;display:flex;flex-direction:column;z-index:40}
.sidebar .brand{padding:8px 10px 14px}
.snav{display:flex;flex-direction:column;gap:2px;overflow-y:auto;min-height:0;padding-bottom:4px;scrollbar-width:thin}
.snav a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;color:var(--muted);font-size:16px;line-height:1.25;white-space:nowrap}
.snav a:hover{background:rgba(255,255,255,.04);color:var(--text)}
.snav a.on{background:var(--accent-soft);color:var(--accent);font-weight:700}
.snav a svg{width:18px;height:18px;flex:0 0 18px;opacity:.9}
.snav .sec{font-size:11.5px;font-weight:800;color:var(--muted);letter-spacing:.3px;padding:13px 12px 5px}
.snav .sec:first-child{padding-top:2px}
.snav .sep{height:1px;background:var(--line);margin:9px 5px}
.sidebar-foot{margin-top:10px;border-top:1px solid var(--line);padding:11px 2px 2px;font-size:12.5px;color:var(--muted)}
.sidebar-foot svg{width:15px;height:15px;flex:0 0 15px;opacity:.8}
.sidebar-foot .who{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right;margin-bottom:7px}
.sidebar-foot a{display:flex;align-items:center;gap:7px;color:var(--muted)}
.sbal{border:1px solid var(--line);border-radius:14px;padding:11px 12px;background:var(--bg2);margin-bottom:10px}
.sbal .sbl{display:block;font-size:11.5px;color:var(--muted);margin-bottom:3px}
.sbal .sbv{display:block;font-size:18px;font-weight:900;letter-spacing:-.3px;color:var(--text);direction:ltr;text-align:right;margin-bottom:9px}
.sidebar .sbal a{display:flex;align-items:center;justify-content:center;height:38px;border-radius:11px;background:linear-gradient(90deg,#3B56D9,#4358E0);color:#fff;font-size:14px;font-weight:800;text-decoration:none;box-shadow:0 10px 22px -14px rgba(77,107,254,.85)}
.sidebar .sbal a:hover{filter:brightness(1.06);color:#fff}
.app-main{margin-right:264px;min-height:100vh;display:flex;flex-direction:column}
.app-main main{padding:24px 0 24px;flex:1 0 auto;width:100%}
.mobilebar{display:flex;align-items:center;gap:10px;height:56px;padding:0 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--panel);z-index:22}
.mobilebar .menubtn{display:none}
.mobilebar .t{font-weight:800;font-size:14.5px}
.mobilebar .tbbar{margin-inline-start:auto;display:flex;align-items:center;gap:8px}
.mobilebar .tchip{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 12px;border-radius:999px;
  border:1px solid var(--line);background:var(--bg2);color:var(--text);font-weight:800;font-size:13px;text-decoration:none;white-space:nowrap}
.mobilebar .tchip svg{width:17px;height:17px;flex:0 0 17px;color:var(--accent)}
.mobilebar .tchip:hover{border-color:var(--accent-line);background:var(--accent-soft)}
.mobilebar .tbell{position:relative;width:36px;height:36px;flex:0 0 36px;border-radius:999px;border:1px solid var(--line);
  background:var(--bg2);color:var(--muted);display:grid;place-items:center;text-decoration:none}
.mobilebar .tbell svg{width:18px;height:18px}
.mobilebar .tbell.has{color:var(--accent);border-color:var(--accent-line);background:var(--accent-soft)}
.mobilebar .tbell i{position:absolute;top:-4px;inset-inline-end:-4px;min-width:17px;height:17px;border-radius:999px;
  background:#E5484D;color:#fff;font-style:normal;font-size:10px;font-weight:800;display:grid;place-items:center;
  padding:0 4px;border:2px solid var(--panel)}
.mobilebar .nwrap{position:relative;display:flex}
.mobilebar .tbell{cursor:pointer;font-family:inherit}
.npanel{position:absolute;top:calc(100% + 10px);inset-inline-end:0;width:364px;max-width:calc(100vw - 24px);
  background:var(--panel);border:1px solid var(--line);border-radius:14px;z-index:60;display:flex;flex-direction:column;
  max-height:min(70vh,540px);overflow:hidden;
  box-shadow:0 24px 60px -20px rgba(8,12,30,.42),0 2px 10px rgba(8,12,30,.08)}
.npanel[hidden]{display:none}
.npanel .nphead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;
  border-bottom:1px solid var(--line);font-size:14px}
.npanel .nphead b{font-weight:800}
.npanel .npcnt{font-size:12px;color:var(--muted)}
.npanel .npbody{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:6px;min-height:0}
.npanel .npitem{display:flex;gap:9px;width:100%;text-align:start;padding:10px;border:0;border-radius:10px;
  background:none;font-family:inherit;font-size:13px;color:var(--text);cursor:pointer;text-decoration:none}
.npanel .npitem:hover{background:var(--bg2)}
.npanel .npitem:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--accent-line);background:var(--bg2)}
.npanel .npitem.new{background:var(--accent-soft)}
.npanel .npdot{width:7px;height:7px;border-radius:50%;background:var(--accent);flex:0 0 7px;margin-top:6px}
.npanel .npitem:not(.new) .npdot{background:transparent}
.npanel .npmain{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto}
.npanel .nptop{display:flex;align-items:center;gap:8px}
.npanel .npwhen{font-size:11.5px;color:var(--muted);margin-inline-start:auto;direction:ltr;unicode-bidi:isolate;white-space:nowrap}
.npanel .nptitle{font-weight:700;font-size:13.5px;line-height:1.45}
.npanel .npdesc{font-size:12.5px;color:var(--muted);line-height:1.6;overflow:hidden;display:-webkit-box;
  -webkit-line-clamp:2;-webkit-box-orient:vertical}
.npanel .npempty{margin:0;padding:26px 12px;text-align:center;font-size:13px;color:var(--muted)}
.npanel .npfoot{border-top:1px solid var(--line);padding:10px 14px;text-align:center}
.npanel .npfoot a{font-size:13px;font-weight:700;color:var(--accent);text-decoration:none}
@media(max-width:900px){.mobilebar .menubtn{display:inline-flex;align-items:center;justify-content:center;
  background:var(--bg2);border:1px solid var(--line2);color:var(--text);border-radius:9px;padding:4px 10px;font-size:16px;cursor:pointer;line-height:1}}
@media(max-width:640px){.hide-sm{display:none}
  .chart{display:flex;align-items:flex-end;gap:10px;height:150px;margin-top:10px}
.chart .col{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;height:100%;background:rgba(255,255,255,.03);border-radius:10px;padding:6px 4px}
.chart .col .fill{width:100%;background:linear-gradient(180deg,var(--accent),rgba(124,92,255,.45));border-radius:8px 8px 3px 3px;min-height:4px}
.stat .value{font-size:20px}
  .keycard .meta{grid-template-columns:1fr}
  .keycard .foot input{width:100%}
  .keycard .foot form{width:100%}}
@media(max-width:900px){
  .sidebar{transform:translateX(100%);transition:transform .18s ease;box-shadow:-24px 0 48px rgba(0,0,0,.5)}
  .sidebar.open{transform:none}
  .app-main{margin-right:0}
  .mobilebar{height:52px;padding:0 12px}
  .mobilebar .t{font-size:13.5px}
  .mobilebar .tchip{height:32px;padding:0 10px;font-size:12px}
  .mobilebar .tbell{width:32px;height:32px;flex-basis:32px}
  .mobilebar .tbell svg{width:16px;height:16px}
  .scrim{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:35;display:none}
  .scrim.on{display:block}
  .npanel{position:fixed;inset-inline:10px;top:58px;width:auto;max-width:none;max-height:calc(100vh - 78px)}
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
  model: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.2M12 12v8"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 3.5 2.5c-.7.3-1 .9-1 1.7v.2"/><circle cx="12" cy="16.6" r=".9" fill="currentColor" stroke="none"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 12H4M8 8l-4 4 4 4M14 4h5v16h-5"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16.5 14.5h1.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 15V10a6 6 0 1 0-12 0v5l-1.6 2.2h15.2z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="9" width="18" height="11" rx="2"/><path d="M3 13h18M12 9v11M12 9c-2.2 0-4-1.3-4-3a2 2 0 0 1 4 0c0 1.7-1.8 3-4 3zM12 9c2.2 0 4-1.3 4-3a2 2 0 0 0-4 0c0 1.7 1.8 3 4 3z"/></svg>',
};

const CONFIRM_CSS = `
.suly-dlg{border:1px solid var(--line2);border-radius:16px;background:var(--panel);color:var(--text);
  padding:0;width:min(420px,calc(100vw - 32px));box-shadow:0 24px 60px rgba(0,0,0,.35);color-scheme:light}
.suly-dlg::backdrop{background:rgba(6,8,18,.72);backdrop-filter:blur(3px)}
.suly-dlg .sd-in{padding:22px 22px 18px}
.suly-dlg h3{margin:0 0 8px;font-size:18px;font-weight:900;color:var(--text)}
.suly-dlg p{margin:0;font-size:13.5px;line-height:1.9;color:var(--muted)}
.suly-dlg .sd-actions{display:flex;gap:8px;margin-top:20px}
.suly-dlg button{height:42px;padding:0 20px;border-radius:11px;font:inherit;font-size:14px;font-weight:800;
  cursor:pointer;border:1px solid var(--line2);background:var(--bg2);color:var(--text)}
.suly-dlg button:hover{filter:brightness(.97)}
.suly-dlg .sd-danger{background:#D64545;border-color:#D64545;color:#fff}
.suly-dlg .sd-ok{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.suly-dlg button:focus{outline:none}
.suly-dlg button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
`;

function confirmDialog() {
  return `<dialog id="sulyConfirm" class="suly-dlg">
  <div class="sd-in">
    <h3 id="sulyConfirmTitle">\u062a\u0623\u0643\u064a\u062f</h3>
    <p id="sulyConfirmMsg"></p>
    <div class="sd-actions">
      <button type="button" class="sd-danger" id="sulyConfirmYes">\u062d\u0630\u0641</button>
      <button type="button" id="sulyConfirmNo">\u0631\u062c\u0648\u0639</button>
    </div>
  </div>
</dialog>`;
}

const CONFIRM_JS = `
(function(){
  var dlg=document.getElementById("sulyConfirm");
  if(!dlg) return;
  var t=document.getElementById("sulyConfirmTitle"), m=document.getElementById("sulyConfirmMsg"),
      yes=document.getElementById("sulyConfirmYes"), no=document.getElementById("sulyConfirmNo");
  var resolver=null;
  function finish(ok){ try{dlg.close();}catch(e){} var r=resolver; resolver=null; if(r) r(ok); }
  yes.addEventListener("click",function(){ finish(true); });
  no.addEventListener("click",function(){ finish(false); });
  dlg.addEventListener("cancel",function(e){ e.preventDefault(); finish(false); });
  dlg.addEventListener("click",function(e){ if(e.target===dlg) finish(false); });
  function ask(o){
    o=o||{};
    t.textContent=o.title||"\u062a\u0623\u0643\u064a\u062f";
    m.textContent=o.message||"";
    yes.textContent=o.confirmLabel||"\u062d\u0630\u0641";
    no.textContent=o.cancelLabel||"\u0631\u062c\u0648\u0639";
    yes.className=o.danger===false?"sd-ok":"sd-danger";
    dlg.showModal();
    return new Promise(function(res){ resolver=res; });
  }
  window.sulyAsk=ask;
  document.addEventListener("submit",function(e){
    var f=e.target;
    if(!f||!f.getAttribute) return;
    var msg=f.getAttribute("data-confirm");
    if(!msg) return;
    if(f.getAttribute("data-confirmed")==="1"){ f.removeAttribute("data-confirmed"); return; }
    e.preventDefault();
    ask({
      message:msg,
      title:f.getAttribute("data-confirm-title")||"\u062a\u0623\u0643\u064a\u062f",
      confirmLabel:f.getAttribute("data-confirm-label")||"\u062d\u0630\u0641",
      cancelLabel:f.getAttribute("data-confirm-cancel-label")||"\u0631\u062c\u0648\u0639",
      danger:f.getAttribute("data-confirm-danger")!=="0"
    }).then(function(ok){
      if(ok){ f.setAttribute("data-confirmed","1"); if(f.requestSubmit) f.requestSubmit(); else f.submit(); }
    });
  },true);
})();
`;

// كل جدول بيتلف في حاوية سكرول أفقي خاصة بيه (overflow-x)، والصفحة نفسها ما بتسكرولش أفقي.
function wrapTables(html) {
  // بنلف الجداول اللي في الـ HTML بس. أي <table> جوه سكريبت أو ستايل أو <pre> ده كود،
  // ولو لفيناه بنكسر الجافاسكريبت اللي في الصفحة (ده اللي كان بيوقف صفحة التجربة).
  const parts = String(html).split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<pre\b[\s\S]*?<\/pre>|<textarea\b[\s\S]*?<\/textarea>)/i);
  for (let i = 0; i < parts.length; i++) {
    if (/^<(script|style|pre|textarea)\b/i.test(parts[i])) continue;
    parts[i] = parts[i]
      .replace(/<table\b/g, '<div class="tblwrap"><table')
      .replace(/<\/table>/g, "</table></div>");
  }
  return parts.join("");
}

export function shell({ title, user = null, active = "", body, showNav = true, brand = true, description = "", path = "", seo = null }) {
  if (user && showNav) return appShell({ title, user, active, body, brand, sections: NAV_SECTIONS });
  return pageShell({ title, user: null, active, body, showNav, description, path, seo });
}

// رؤوس الفهرسة: canonical + hreflang + Open Graph + JSON-LD للصفحات العامة بس.
function jsonLd(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;
}

function seoHead({ path, title, description, seo }) {
  const info = { ...(pageSeo(path) || {}), ...(seo || {}) };
  const canonical = SITE + path;
  const desc = [description || info.descAr || "", info.descEn || ""].filter(Boolean).join(" · ");
  const fullTitle = `${title} — ${APP_NAME}`;
  const blocks = [organizationLd(), websiteLd()];
  if (info && info.jsonLd) blocks.push(...[].concat(info.jsonLd));
  return [
    `<link rel="canonical" href="${canonical}">`,
    `<link rel="alternate" hreflang="ar" href="${canonical}">`,
    `<link rel="alternate" hreflang="en" href="${canonical}">`,
    `<link rel="alternate" hreflang="x-default" href="${canonical}">`,
    `<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large,max-video-preview:-1">`,
    `<link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt">`,
    desc ? `<meta name="description" content="${escapeHtml(desc)}">` : "",
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escapeHtml(APP_NAME)}">`,
    `<meta property="og:title" content="${escapeHtml(fullTitle)}">`,
    desc ? `<meta property="og:description" content="${escapeHtml(desc)}">` : "",
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${SITE}/apple-touch-icon.png">`,
    `<meta property="og:locale" content="ar_EG">`,
    `<meta property="og:locale:alternate" content="en_US">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(fullTitle)}">`,
    desc ? `<meta name="twitter:description" content="${escapeHtml(desc)}">` : "",
    ...blocks.map(jsonLd),
  ].filter(Boolean).join("\n");
}

// قوائم التطبيق مقسّمة أقسام بعناوين صغيرة (نفس ترتيب مرجع gateai عند سولي).
// لوحة التحكم (الأدمن) بتتحط أول عنصر في «ابدأ» وبتظهر للأدمن بس.
const NAV_SECTIONS = [
  ["ابدأ", [
    ["/dashboard", "لوحتي", "dashboard", "dashboard"],
    ["/keys", "المفاتيح", "keys", "keys"],
    ["/guide", "دليل الربط", "guide", "model"],
    ["/docs", "التوثيق", "docs", "docs"],
  ]],
  ["النماذج", [
    ["/models", "الموديلات", "models", "model"],
    ["/playground", "التجربة", "playground", "bolt"],
  ]],
  ["الحساب", [
    ["/billing", "الرصيد والشحن", "billing", "wallet"],
    ["/usage", "الاستخدام", "usage", "usage"],
    ["/notifications", "الإشعارات", "notifications", "bell"],
    ["/account", "الحساب", "account", "account"],
    ["/support", "الدعم", "support", "help"],
  ]],
];

const ADMIN_NAV = [
  ["/admin", "نظرة عامة", "overview", "dashboard"],
  ["/admin/users", "المستخدمون", "users", "account"],
  ["/admin/models", "الموديلات", "models", "model"],
  ["/admin/providers", "المزودون", "providers", "bolt"],
  ["/admin/topups", "طلبات الشحن", "topups", "usage"],
  ["/admin/usage", "الاستخدامات", "usage", "usage"],
  ["/admin/codes", "الأكواد", "codes", "keys"],
  ["/admin/notifications", "الإشعارات", "notifications", "bell"],
  ["/admin/backups", "النسخ الاحتياطية", "backups", "docs"],
  ["/admin/settings", "الإعدادات", "settings", "docs"],
];

export function adminShell({ title, admin, active = "", body }) {
  return appShell({ title, user: admin, active, body, items: ADMIN_NAV, back: true });
}

// جرس الإشعارات + اللوحة المنسدلة اللي بتفتح تحته (وصفحة كاملة لوحدها على /notifications).
function notifBell(user) {
  const list = Array.isArray(user.recent_notifs) ? user.recent_notifs : [];
  const unread = Number(user.unread_count) || 0;
  const rows = list.length
    ? list
        .map((n) => {
          const kind = NOTIF_KINDS[n.kind] || NOTIF_KINDS.free;
          const target = notifTarget(n.kind, n.link);
          const isNew = !n.read_at;
          const inner = `<span class="npdot" aria-hidden="true"></span><span class="npmain">
              <span class="nptop"><span class="badge ${kind.cls}">${escapeHtml(kind.label)}</span><span class="npwhen">${escapeHtml(fmtWhenSeconds(n.created_at))}</span></span>
              <span class="nptitle">${escapeHtml(n.title)}</span>
              ${n.body ? `<span class="npdesc">${escapeHtml(n.body)}</span>` : ""}
            </span>`;
          const cls = `npitem${isNew ? " new" : ""}`;
          const nid = escapeHtml(n.id);
          return target
            ? `<a class="${cls}" href="${escapeHtml(target)}" data-nid="${nid}">${inner}</a>`
            : `<button type="button" class="${cls}" data-nid="${nid}">${inner}</button>`;
        })
        .join("")
    : `<p class="npempty">مفيش إشعارات لسه.</p>`;
  return `<div class="nwrap">
        <button type="button" class="tbell${unread > 0 ? " has" : ""}" id="nbell" aria-haspopup="dialog" aria-expanded="false" aria-controls="npanel" title="الإشعارات" aria-label="الإشعارات${unread > 0 ? ` (${unread} غير مقروء)` : ""}">${ICONS.bell}${unread > 0 ? `<i>${unread > 9 ? "9+" : unread}</i>` : ""}</button>
        <div class="npanel" id="npanel" role="dialog" aria-label="الإشعارات" hidden>
          <div class="nphead"><b>الإشعارات</b><span class="npcnt">${unread > 0 ? `${unread} غير مقروء` : "كله مقروء"}</span></div>
          <div class="npbody" id="npbody">${rows}</div>
          <div class="npfoot"><a href="/notifications">كل الإشعارات</a></div>
        </div>
      </div>
      <script>${NOTIF_JS}</script>`;
}

// لازم بعد brandCss: في الثيم الفاتح الهيدر والـmain الاتنين z-index:1، فالـmain بيكسب بالترتيب ويغطي اللوحة.
const NOTIF_CSS = `
body.brand-suly .mobilebar.topbar{position:relative;z-index:3}
`;

const NOTIF_JS = `
(function(){
  var wrap=document.querySelector('.nwrap'),btn=document.getElementById('nbell'),panel=document.getElementById('npanel');
  if(!wrap||!btn||!panel) return;
  function items(){return Array.prototype.slice.call(panel.querySelectorAll('.npitem'));}
  function open(){
    panel.hidden=false; btn.setAttribute('aria-expanded','true');
    document.addEventListener('keydown',onKey,true);
    document.addEventListener('mousedown',onDoc,true);
    var f=items()[0]; if(f){ try{f.focus();}catch(e){} }
  }
  function close(back){
    if(panel.hidden) return;
    panel.hidden=true; btn.setAttribute('aria-expanded','false');
    document.removeEventListener('keydown',onKey,true);
    document.removeEventListener('mousedown',onDoc,true);
    if(back){ try{btn.focus();}catch(e){} }
  }
  function onDoc(e){ if(!wrap.contains(e.target)) close(false); }
  function onKey(e){
    if(panel.hidden) return;
    if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); close(true); return; }
    var list=items(); if(!list.length) return;
    var i=list.indexOf(document.activeElement);
    if(e.key==='ArrowDown'){ e.preventDefault(); (list[i+1]||list[0]).focus(); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); (list[i-1]||list[list.length-1]).focus(); }
    else if(e.key==='Home'){ e.preventDefault(); list[0].focus(); }
    else if(e.key==='End'){ e.preventDefault(); list[list.length-1].focus(); }
    else if(e.key==='Tab'){
      if(!e.shiftKey && document.activeElement===list[list.length-1]) close(false);
      else if(e.shiftKey && document.activeElement===list[0]) close(false);
    }
  }
  btn.addEventListener('click',function(e){ e.preventDefault(); if(panel.hidden) open(); else close(true); });
  btn.addEventListener('keydown',function(e){ if(e.key==='ArrowDown'&&panel.hidden){ e.preventDefault(); open(); } });
  function bump(d){
    var b=btn.querySelector('i'), n=parseInt((b&&b.textContent)||'0',10)||0; n=Math.max(0,n+d);
    if(n<=0){ if(b) b.parentNode.removeChild(b); btn.classList.remove('has'); }
    else if(b){ b.textContent=n>9?'9+':String(n); }
    var c=panel.querySelector('.npcnt'); if(c) c.textContent=n>0?(n+' غير مقروء'):'كله مقروء';
  }
  panel.addEventListener('click',function(e){
    var it=e.target.closest?e.target.closest('.npitem'):null; if(!it) return;
    var id=it.getAttribute('data-nid')||'';
    if(id && it.classList.contains('new')){
      it.classList.remove('new'); bump(-1);
      try{ var fd=new URLSearchParams(); fd.append('id',id);
        fetch('/notifications/read',{method:'POST',body:fd,headers:{'x-requested-with':'fetch'},keepalive:true,credentials:'same-origin'});
      }catch(err){}
    }
    if(!it.getAttribute('href')) e.preventDefault();
  });
})();
`;

function appShell({ title, user, active, body, items: navList = null, sections = null, back = false, brand = true }) {
  const link = ([href, label, key, icon]) =>
    `<a href="${href}" class="${active === key ? "on" : ""}">${ICONS[icon]}<span>${label}</span></a>`;
  // أول عنصر: «رجوع للتطبيق» في لوحة الأدمن، أو «إدارة المنصة» لصاحب الحساب الأدمن.
  const lead = back
    ? [["/dashboard", "رجوع للتطبيق", "", "dashboard"]]
    : user.role === "admin"
      ? [["/admin", "إدارة المنصة", "admin", "admin"]]
      : [];
  const items = sections
    ? sections
        .map(
          ([head, links], i) =>
            `<div class="sec">${escapeHtml(head)}</div>` +
            (i === 0 ? lead.concat(links) : links).map(link).join("")
        )
        .join("")
    : lead.concat(navList || []).map(link).join("");
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(APP_NAME)}</title>
<meta name="theme-color" content="${brand ? "#F6F8FE" : "#070B16"}">
${brandIcons()}
<style>${CSS}${helpCss()}${brand ? brandCss() : ""}${CONFIRM_CSS}${NOTIF_CSS}</style>
${brand ? brandHead() : ""}
</head>
<body class="app-body${brand ? " brand-suly" : ""}">
<aside class="sidebar" id="sidebar">
  <a class="brand" href="${back ? "/admin" : "/dashboard"}"><span class="mark">${brand ? brandMark() : "S"}</span><span>${escapeHtml(APP_NAME)}<small>${escapeHtml(BRAND)}</small></span></a>
  <nav class="snav">${items}</nav>
  <div class="sidebar-foot">
    <div class="sbal">
      <span class="sbl">رصيدك الحالي</span>
      <b class="sbv">${fmtEgpAuto(user.balance_micros)}</b>
      <a href="/billing">اشحن رصيدك</a>
    </div>
  </div>
</aside>
<div class="scrim" id="scrim"></div>
<div class="app-main">
  <header class="mobilebar topbar">
    <button id="sideToggle" class="menubtn" aria-label="القائمة">☰</button>
    <span class="t">${escapeHtml(APP_NAME)}</span>
    <div class="tbbar">
      <a class="tchip" href="/billing" title="المحفظة والشحن">${ICONS.wallet}<span>${fmtEgpAuto(user.balance_micros)}</span></a>
      ${notifBell(user)}
    </div>
  </header>
  <main><div class="wrap">${wrapTables(body)}</div></main>
  <footer class="footer"><div class="wrap footer-legal">
    <span>${escapeHtml(BRAND)}</span>
    <nav class="footer-links">${LEGAL_FOOTER_LINKS.map((l) => `<a href="${l.href}"${l.external ? ' target="_blank" rel="noopener"' : ""}>${escapeHtml(l.label)}</a>`).join("")}</nav>
    <span>${escapeHtml(APP_NAME)}</span>
  </div></footer>
</div>
${confirmDialog()}
${helpBubble()}
<script>${SCRIPT}</script>
<script>${CONFIRM_JS}</script>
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

function pageShell({ title, user = null, active = "", body, showNav = true, brand = true, description = "", path = "", seo = null }) {
  const navItems = user
    ? [
        ["/dashboard", "لوحتي", "dashboard"],
        ["/usage", "الاستخدام", "usage"],
        ["/docs", "التوثيق", "docs"],
        ["/support", "الدعم", "support"],
        ...(user.role === "admin" ? [["/admin", "الأدمن", "admin"]] : []),
      ]
    : [
        ["/docs", "التوثيق", "docs"],
        ["/help", "المساعدة", "help"],
        ["/support", "الدعم", "support"],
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
${path ? seoHead({ path, title, description, seo }) : `<meta name="robots" content="noindex,nofollow">${description ? `<meta name="description" content="${escapeHtml(description)}">` : ""}`}
<meta name="theme-color" content="${brand ? "#F6F8FE" : "#070B16"}">
${brandIcons()}
<style>${CSS}${helpCss()}${brand ? brandCss() : ""}${CONFIRM_CSS}</style>
${brand ? brandHead() : ""}
</head>
<body class="${brand ? "brand-suly" : ""}">
<header class="topbar"><div class="wrap topbar-in">
  <a class="brand" href="/"><span class="mark">${brand ? brandMark() : "S"}</span><span>${escapeHtml(APP_NAME)}<small>${escapeHtml(BRAND)}</small></span></a>
  ${nav}
</div></header>
<main><div class="wrap">${wrapTables(body)}</div></main>
<footer class="footer"><div class="wrap footer-legal">
  <span>${escapeHtml(BRAND)}</span>
  <nav class="footer-links">${LEGAL_FOOTER_LINKS.map((l) => `<a href="${l.href}"${l.external ? ' target="_blank" rel="noopener"' : ""}>${escapeHtml(l.label)}</a>`).join("")}</nav>
  <span>${escapeHtml(APP_NAME)}</span>
</div></footer>
${confirmDialog()}
${helpBubble()}
<script>${SCRIPT}</script>
<script>${CONFIRM_JS}</script>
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
