// صفحة «التوليد متوقف مؤقتًا» — نفس شكل صفحة توليد الأكواد بالظبط،
// بس مفيش خانة ولا زرار ولا سكريبت. بتظهر لما CODES_ENABLED = "0".
import { BRAND_LOGO, BRAND_NAME } from "./brand.js";

export function codesPausedPage() {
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
    padding:30px 22px 26px;box-shadow:0 26px 60px -34px rgba(16,32,64,.45);
    text-align:center;
  }
  .ico{
    width:56px;height:56px;margin:0 auto 16px;border-radius:18px;
    display:flex;align-items:center;justify-content:center;
    background:linear-gradient(135deg,rgba(77,107,254,.12),rgba(110,139,255,.16));
    color:var(--accent);
  }
  .ico svg{width:28px;height:28px}
  h1{margin:0 0 10px;font-size:22px;line-height:1.4;letter-spacing:-.3px}
  .sub{margin:0;font-size:12.5px;line-height:1.9;color:var(--muted)}
  .note{
    margin:16px 0 0;padding:12px 14px;border-radius:13px;
    background:#F6F8FB;border:1px solid var(--line);
    font-size:12.5px;line-height:1.8;color:#3E4B60;
  }
  .foot{width:100%;max-width:430px;margin:26px auto 0;display:flex;gap:10px;justify-content:center;flex-wrap:nowrap;flex:0 0 auto}
  .foot a{
    position:relative;flex:1 1 0;min-width:0;height:46px;padding:0 16px;
    display:inline-flex;align-items:center;justify-content:center;
    border-radius:999px;border:1px solid rgba(255,255,255,.22);
    background:linear-gradient(135deg,#5B78FF,#8098FF);
    color:#fff;font-size:14px;font-weight:800;letter-spacing:.1px;text-decoration:none;
    white-space:nowrap;
    box-shadow:0 14px 26px -14px rgba(77,107,254,.75), inset 0 1px 0 rgba(255,255,255,.38);
  }
  @media(max-width:380px){ .foot a{font-size:13px;padding:0 12px} h1{font-size:21px} }
</style>
</head>
<body>
  <main class="wrap">
    <div class="brand">
      <img src="${BRAND_LOGO}" alt="${BRAND_NAME}" />
      <span>${BRAND_NAME}</span>
    </div>
    <section class="card">
      <div class="ico">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5"/><path d="M12 16.2v.3"/></svg>
      </div>
      <h1>التوليد متوقف مؤقتًا</h1>
      <p class="sub">توليد الأكواد الجديدة موقوف حاليًا.</p>
      <p class="note">لو معاك كود استلمته قبل كده، لسه شغال زي ما هو ومش متأثر.</p>
    </section>
  </main>

  <nav class="foot" aria-label="روابط سولي">
      <a href="https://suly.cloud" target="_blank" rel="noopener">موقع الشركة</a>
      <a href="https://api.suly.cloud" target="_blank" rel="noopener">بوابة الـ API</a>
  </nav>
</body>
</html>`;
}
