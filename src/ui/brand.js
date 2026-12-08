// هوية الشركة الأم (suly.cloud) — بتتطبق على كل الصفحات.
// الألوان والخط مأخوذين من موقع الشركة نفسه: أزرق #4D6BFE على أبيض، وخط Tajawal.

export const BRAND_NAME = "Suly Technologies";
export const BRAND_LOGO = "data:image/png;base64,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";

/** وسوم الخطوط في <head> */
export function brandHead() {
  return [
    '<link rel="stylesheet" href="/assets/fonts.css">',
  ].join("");
}

/** أيقونات المتصفح (الفافيكون) — نفس العلامة، ومربوطة من كل صفحة. */
export function brandIcons() {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
  ].join("");
}

/** شعار الشركة جوه المربع الصغير في السايدبار والشريط العلوي */
export function brandMark() {
  return '<img src="' + BRAND_LOGO + '" alt="' + BRAND_NAME + '" />';
}

/** تجاوزات الهوية: بتتضاف بعد الـ CSS الأساسي وبتشتغل على body.brand-suly */
export function brandCss() {
  return `body.brand-suly{
  --bg:#F6F8FE; --bg2:#FFFFFF; --panel:#FFFFFF; --panel2:#F7F9FF;
  --line:#E3E7F2; --line2:#D9DFEF;
  --text:#1B2334; --muted:#5F6571;
  --accent:#4D6BFE; --accent-ink:#FFFFFF;
  --accent-soft:rgba(77,107,254,.10); --accent-line:rgba(77,107,254,.22);
  --ok:#0E9F6E; --warn:#B7791F; --bad:#D64545;
  --radius:16px;
  background:#F6F8FE; color:#1B2334;
  font-family:"Tajawal","Inter",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;
}
body.brand-suly::before{content:"";position:fixed;inset:0 0 auto 0;height:380px;pointer-events:none;z-index:0;
  background:radial-gradient(95% 60% at 50% -10%, rgba(77,107,254,.16) 0%, rgba(77,107,254,0) 72%)}
body.brand-suly .app-main,body.brand-suly main,body.brand-suly .topbar{position:relative;z-index:1}
body.brand-suly h1{font-size:28px;font-weight:900;letter-spacing:-.3px;color:#1B2334}
body.brand-suly h2,body.brand-suly h3{font-weight:900;letter-spacing:-.2px;color:#1B2334}
body.brand-suly a{color:#3B56D9}
body.brand-suly .mono,body.brand-suly code{color:#26304A}

/* ===== الشريط العلوي والفوتر (الصفحات العامة) ===== */
body.brand-suly .topbar{background:rgba(255,255,255,.82);border-bottom:1px solid var(--line);backdrop-filter:blur(10px)}
body.brand-suly .nav a{color:#4A5468}
body.brand-suly .nav a:hover{background:rgba(77,107,254,.07);color:#1B2334}
body.brand-suly .nav a.on{background:rgba(77,107,254,.10);color:#3B56D9}
body.brand-suly .footer{border-top:1px solid var(--line);color:var(--muted)}
body.brand-suly .hero .lead{color:#4A5468}
body.brand-suly .hero h1{font-size:36px}
body.brand-suly .pill{background:#FFFFFF;border:1px solid var(--line2);color:#5F6571}
body.brand-suly .feature .ico{background:rgba(77,107,254,.10);border:1px solid rgba(77,107,254,.18);color:#3B56D9}
body.brand-suly .feature .mono{color:#3B56D9 !important}

/* ===== السايدبار والموبايل (التطبيق والأدمن) ===== */
body.brand-suly .sidebar{background:#FFFFFF;border-left:1px solid var(--line)}
body.brand-suly .brand{color:#1B2334;font-weight:900}
body.brand-suly .brand small{color:var(--muted);font-weight:500}
body.brand-suly .brand .mark{width:34px;height:34px;background:#fff;border:1px solid var(--line);padding:2px;border-radius:11px;overflow:hidden}
body.brand-suly .brand .mark img{width:100%;height:100%;display:block;border-radius:9px;object-fit:contain}
body.brand-suly .snav a{color:#4A5468;font-weight:500}
body.brand-suly .snav a:hover{background:rgba(77,107,254,.06);color:#1B2334}
body.brand-suly .snav a.on{background:rgba(77,107,254,.10);color:#3B56D9;font-weight:700}
body.brand-suly .snav .sep{background:var(--line)}
body.brand-suly .sidebar-foot{color:var(--muted)}
body.brand-suly .sidebar-foot a{color:var(--muted)}
body.brand-suly .sidebar .sbal a{color:#FFFFFF}
body.brand-suly .mobilebar{background:rgba(255,255,255,.94);border-bottom:1px solid var(--line)}
body.brand-suly .mobilebar button{background:#FFFFFF;border:1px solid var(--line2);color:#1B2334}
body.brand-suly .scrim{background:rgba(27,35,52,.40)}

/* ===== الكروت ===== */
body.brand-suly .card,body.brand-suly .keycard{background:#FFFFFF;border:1px solid var(--line);border-radius:16px;
  box-shadow:0 1px 2px rgba(27,35,52,.04),0 14px 34px -26px rgba(27,35,52,.45)}
body.brand-suly .stat .ico{background:rgba(77,107,254,.10);border:1px solid rgba(77,107,254,.18);color:#3B56D9}
body.brand-suly .stat .value{font-weight:900;color:#1B2334}
body.brand-suly .stat .label,body.brand-suly .stat .hint{color:var(--muted)}

/* ===== الأزرار ===== */
body.brand-suly .btn{background:#FFFFFF;border:1px solid var(--line2);color:#1B2334;font-weight:600}
body.brand-suly .btn:hover{background:#F3F6FE;border-color:#C6D2EE}
body.brand-suly .btn-primary{background:linear-gradient(90deg,#3B56D9,#4D6BFE);border-color:transparent;color:#fff;font-weight:700;
  box-shadow:0 10px 22px -12px rgba(77,107,254,.75)}
body.brand-suly .btn-primary:hover{filter:brightness(1.06)}
body.brand-suly .btn-danger{background:rgba(214,69,69,.07);border-color:rgba(214,69,69,.28);color:#B43B3B}
body.brand-suly .btn-ok{background:rgba(16,185,129,.09);border-color:rgba(16,185,129,.28);color:#0B7A57}
body.brand-suly .inline-form button,body.brand-suly .tabs a,body.brand-suly .tabs button{background:#FFFFFF;border:1px solid var(--line2);color:#5F6571}
body.brand-suly .tabs .on{background:rgba(77,107,254,.10);border-color:rgba(77,107,254,.28);color:#3B56D9}

/* ===== الشارت والبار ===== */
body.brand-suly .chart .col{background:#F4F7FE;border:1px solid #EDF1F9;border-radius:12px}
body.brand-suly .chart .col i,body.brand-suly .chart .col .fill{background:linear-gradient(180deg,#4D6BFE,rgba(77,107,254,.25))}
body.brand-suly .chart .col .d,body.brand-suly .chart .col .v{color:#5F6571}
body.brand-suly .bar{background:rgba(27,35,52,.08)}
body.brand-suly .bar>i{background:linear-gradient(90deg,#3B56D9,#4D6BFE)}

/* ===== الجداول والفورمز والكود ===== */
body.brand-suly th{color:#5F6571;border-bottom:1px solid var(--line)}
body.brand-suly td{border-bottom:1px solid #EEF2FA}
body.brand-suly .list-reset li,body.brand-suly .art-list a{border-bottom:1px solid #EEF2FA}
body.brand-suly input,body.brand-suly select,body.brand-suly textarea{background:#FFFFFF;border:1px solid var(--line2);color:#1B2334}
body.brand-suly input::placeholder,body.brand-suly textarea::placeholder{color:#98A2B8}
body.brand-suly input:focus,body.brand-suly select:focus,body.brand-suly textarea:focus{border-color:rgba(77,107,254,.65);box-shadow:0 0 0 3px rgba(77,107,254,.14)}
body.brand-suly .keybox code,body.brand-suly .mail-box code{background:#F6F8FE;border:1px solid var(--line);color:#26304A}
body.brand-suly .code{background:#F6F8FE;border:1px solid var(--line)}
body.brand-suly .code pre{color:#26304A}
body.brand-suly .code .copy{background:#FFFFFF;border:1px solid var(--line2);color:#5F6571}
body.brand-suly .code .copy:hover{color:#1B2334;background:#F1F5FD}
body.brand-suly .errtable code{color:#26304A}
body.brand-suly #support-preview{background:#F6F8FE;border:1px solid var(--line);color:#26304A}

/* ===== الشارات والحالات ===== */
body.brand-suly .badge{background:#F7F9FF;border:1px solid var(--line2);color:#5F6571}
body.brand-suly .badge.ok{color:#0B7A57;background:rgba(16,185,129,.10);border-color:rgba(16,185,129,.22)}
body.brand-suly .badge.bad{color:#B43B3B;background:rgba(214,69,69,.08);border-color:rgba(214,69,69,.22)}
body.brand-suly .badge.warn{color:#96631A;background:rgba(245,185,66,.14);border-color:rgba(245,185,66,.30)}
body.brand-suly .badge.accent{color:#3B56D9;background:rgba(77,107,254,.10);border-color:rgba(77,107,254,.20)}
body.brand-suly .flash.ok{background:rgba(16,185,129,.08);border-color:rgba(16,185,129,.24);color:#0B7A57}
body.brand-suly .flash.err{background:rgba(214,69,69,.07);border-color:rgba(214,69,69,.24);color:#B43B3B}
body.brand-suly .msg.user{background:rgba(77,107,254,.08);border:1px solid rgba(77,107,254,.20)}
body.brand-suly .msg.bot{background:#F7F9FF;border:1px solid var(--line)}

/* ===== كروت الموديلات وصفحة الموديل ===== */
body.brand-suly .mcard{border:1px solid var(--line);background:#FFFFFF;
  box-shadow:0 1px 2px rgba(27,35,52,.04),0 18px 40px -30px rgba(27,35,52,.45)}
body.brand-suly .mcard:hover{border-color:rgba(77,107,254,.45);box-shadow:0 1px 2px rgba(27,35,52,.05),0 22px 46px -26px rgba(77,107,254,.45)}
body.brand-suly .mfam{background:linear-gradient(145deg,#4D6BFE,#3B56D9)}
body.brand-suly .mbadge{background:rgba(77,107,254,.10);border-color:rgba(77,107,254,.20);color:#3B56D9}
body.brand-suly .mpair{border-top:1px solid #EEF2FA}
body.brand-suly .mtag{background:#F4F7FE;border:1px solid var(--line);color:#5F6571}
body.brand-suly .mgradient{background:linear-gradient(90deg,#3B56D9,#4D6BFE);box-shadow:0 10px 22px -14px rgba(77,107,254,.8);color:#fff}
body.brand-suly .scard,body.brand-suly .dhero{border:1px solid var(--line);background:#FFFFFF;
  box-shadow:0 1px 2px rgba(27,35,52,.04),0 14px 34px -28px rgba(27,35,52,.40)}
body.brand-suly .scard:hover{border-color:rgba(77,107,254,.40)}
body.brand-suly .blogstrip{background:rgba(77,107,254,.07);border-color:rgba(77,107,254,.18)}

/* ===== صفحة التجربة ===== */
body.brand-suly .pg-bubble{background:#F4F7FE;border:1px solid var(--line)}
body.brand-suly .pg-msg.me .pg-bubble{background:linear-gradient(135deg,#4D6BFE,#3B56D9);border-color:transparent;color:#fff}
body.brand-suly .pg-meta b{color:#3B56D9}
body.brand-suly .pg-err{background:rgba(214,69,69,.07);border:1px solid rgba(214,69,69,.25);color:#B43B3B}
body.brand-suly .pg-err a{color:#B43B3B}
body.brand-suly .pg-composer{background:#F8FAFF;border-top:1px solid var(--line)}
body.brand-suly .pg-warn{background:rgba(245,185,66,.12);border:1px solid rgba(245,185,66,.32);color:#96631A}
body.brand-suly .pg-head{border-bottom:1px solid var(--line)}

/* ===== صفحة الدعم والمساعدة ===== */
body.brand-suly .lead-sm{color:#4A5468}
body.brand-suly .faq{background:#FBFCFE;border:1px solid var(--line)}
body.brand-suly .faq-a{color:var(--muted)}
body.brand-suly .steps{color:var(--muted)}
body.brand-suly .note{border-inline-start:3px solid rgba(77,107,254,.35);color:var(--muted)}
body.brand-suly .art-list a:hover{color:#3B56D9}

/* ===== فقاعة المساعدة ===== */
body.brand-suly .help-fab{background:#FFFFFF;border-color:transparent;box-shadow:0 0 0 1px rgba(27,35,52,.06),0 14px 30px -12px rgba(77,107,254,.5)}
body.brand-suly .help-panel{background:#FFFFFF;color:#1B2334;border:1px solid var(--line2);box-shadow:0 24px 60px -20px rgba(27,35,52,.35)}
body.brand-suly .help-head{border-bottom:1px solid var(--line)}
body.brand-suly .help-head,body.brand-suly .help-head strong,body.brand-suly .help-q,body.brand-suly .help-empty{color:#1B2334}
body.brand-suly .help-search input{background:#FFFFFF;border-color:var(--line2);color:#1B2334}
body.brand-suly .help-search input::placeholder{color:#98A2B8}
body.brand-suly .help-x{color:#5F6571}
body.brand-suly .help-x:hover{background:#F1F5FD;color:#1B2334}
body.brand-suly .help-btn{background:#FFFFFF;border-color:var(--line2);color:#1B2334}
body.brand-suly .help-btn:hover{background:#F3F6FE}
body.brand-suly .help-btn-primary{background:linear-gradient(90deg,#3B56D9,#4D6BFE);border-color:transparent;color:#fff}
body.brand-suly .help-a{color:#5F6571}
body.brand-suly .help-empty{color:#5F6571}
body.brand-suly .help-search input::placeholder{color:#98A2B8}
body.brand-suly .help-item:hover{background:#F5F8FE}
body.brand-suly .help-foot{border-top:1px solid var(--line);color:#5F6571}

@media(max-width:640px){
  body.brand-suly .brand small{display:none}
  body.brand-suly .brand .mark{width:30px;height:30px;border-radius:9px}
  body.brand-suly .nav{gap:2px}
  body.brand-suly .nav a{padding:5px 8px;font-size:12.5px}
  body.brand-suly .topbar-in{height:auto;min-height:54px;padding:6px 0;gap:8px}
  body.brand-suly .chart{gap:6px}
  body.brand-suly .chart .col{padding:5px 3px}
  body.brand-suly .chart .col .v{display:none}
  body.brand-suly .hero h1{font-size:27px}
}`;
}
