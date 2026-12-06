import { handleWeb } from "./routes/web.js";
import { handleApi } from "./routes/api.js";
import { handleAuth } from "./auth/index.js";
import { json } from "./lib/http.js";
import { APP_NAME, BRAND } from "./config.js";

function errorPage(ref, path) {
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>حصل خطأ — ${APP_NAME}</title>
<style>
 body{margin:0;background:#07080B;color:#E8ECF4;font-family:"IBM Plex Sans Arabic","Segoe UI",system-ui,sans-serif;
   min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;
   background:radial-gradient(700px 420px at 50% 0%, rgba(124,92,255,.22), transparent 62%), #07080B}
 .card{background:#101018;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:26px;max-width:460px;width:100%}
 h1{margin:0 0 10px;font-size:20px}
 p{margin:0 0 8px;font-size:14px;line-height:1.9;color:#B9C4DA}
 .ref{font-family:ui-monospace,monospace;font-size:12px;color:#8B93A7;direction:ltr;text-align:left;margin:12px 0 16px}
 a{display:inline-block;background:linear-gradient(135deg,#8B6CFF,#6B4BFF);color:#fff;text-decoration:none;
   padding:10px 18px;border-radius:10px;font-weight:700;font-size:14px}
</style></head><body>
<div class="card">
  <h1>حصل خطأ مش متوقع</h1>
  <p>الخطوة اللي عملتها ما اتنفذتش. جرّب تاني، ولو الخطأ فضل ابعت الكود اللي تحت للدعم.</p>
  <div class="ref">REF ${ref} · ${path.replace(/[<>&]/g, "")}</div>
  <a href="/dashboard">رجوع للوحة</a>
</div>
</body></html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/v1/")) return await handleApi(request, env, url);
      const authResponse = await handleAuth(request, env, url);
      if (authResponse) return authResponse;
      if (url.pathname === "/healthz") return json({ ok: true, app: APP_NAME, brand: BRAND });
      return await handleWeb(request, env, url);
    } catch (err) {
      console.error("unhandled", err && err.stack ? err.stack : err);
      if (url.pathname.startsWith("/v1/")) {
        return json({ error: { message: "خطأ داخلي في السيرفر.", type: "server_error" } }, 500);
      }
      const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
      console.error("error-ref", ref, url.pathname);
      return new Response(errorPage(ref, url.pathname), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
