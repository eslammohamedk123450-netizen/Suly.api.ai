import { handleWeb } from "./routes/web.js";
import { handleApi } from "./routes/api.js";
import { handleAuth } from "./auth/index.js";
import { json } from "./lib/http.js";
import { APP_NAME, BRAND } from "./config.js";
import { brandMark, brandIcons } from "./ui/brand.js";
import { faviconResponse } from "./ui/icons.js";
import { createBackup } from "./lib/backups.js";
import { mailerStatus } from "./lib/mailer.js";
import { refreshEgpRate } from "./lib/money.js";
import { adminPath } from "./lib/adminpath.js";
import { handleCode, warmCodes, codesEnabled } from "./lib/codes.js";
import { fontsCss, fontFile } from "./lib/fonts.js";
import { robotsTxt, sitemapXml, llmsTxt, llmsFullTxt, googleVerifyFile } from "./lib/seo.js";
import { listModels, isFreeNow, freeUntilLabel } from "./lib/models.js";

function errorPage(ref, path) {
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${brandIcons()}
<title>حصل خطأ — ${APP_NAME}</title>
<link rel="stylesheet" href="/assets/fonts.css">
<style>
 body{margin:0;background:#F6F8FE;color:#1B2334;font-family:"Tajawal","Segoe UI",system-ui,sans-serif;
   min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;
   background:radial-gradient(760px 460px at 50% 0%, rgba(77,107,254,.16), transparent 62%), #F6F8FE}
 .card{background:#fff;border:1px solid #E3E7F2;border-radius:18px;padding:26px;max-width:460px;width:100%;
   box-shadow:0 2px 4px rgba(27,35,52,.04), 0 26px 60px -34px rgba(27,35,52,.4)}
 .logo{width:52px;height:52px;margin:0 0 16px;padding:3px;border:1px solid #E3E7F2;border-radius:14px}
 .logo img{width:100%;height:100%;display:block;object-fit:contain;border-radius:11px}
 h1{margin:0 0 10px;font-size:22px;font-weight:900;letter-spacing:-.3px;color:#1B2334}
 p{margin:0 0 8px;font-size:14px;line-height:1.9;color:#4A5468}
 .ref{font-family:ui-monospace,monospace;font-size:12px;color:#5F6571;direction:ltr;text-align:left;margin:12px 0 16px}
 a{display:inline-block;background:linear-gradient(90deg,#3B56D9,#4D6BFE);color:#fff;text-decoration:none;
   padding:10px 18px;border-radius:10px;font-weight:700;font-size:14px;box-shadow:0 10px 24px -12px rgba(77,107,254,.8)}
</style></head><body>
<div class="card">
  <div class="logo">${brandMark()}</div>
  <h1>حصل خطأ مش متوقع</h1>
  <p>الخطوة اللي عملتها ما اتنفذتش. جرّب تاني، ولو الخطأ فضل ابعت الكود اللي تحت للدعم.</p>
  <div class="ref">REF ${ref} · ${path.replace(/[<>&]/g, "")}</div>
  <a href="/dashboard">رجوع للوحة</a>
</div>
</body></html>`;
}

// رؤوس أمان على كل رد.
const SECURITY_HEADERS = {
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "geolocation=(), microphone=(), camera=(), payment=()",
  "strict-transport-security": "max-age=15552000",
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
};

function harden(response) {
  try {
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      // الصفحات اللي بتحدد CSP خاص بيها (زي صفحة توليد الكود اللي بتنده JSONP) بتسيب سياستها.
      if (k === "content-security-policy" && headers.has(k)) continue;
      headers.set(k, v);
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch {
    return response;
  }
}

/** روابط لوحة التحكم جوه الصفحات بتتحول للمسار السرّي. */
async function withAdminBase(response, env) {
  const base = adminPath(env);
  if (!base) return response;
  // التحويلات (Location) بترجع /admin/... من الكود، فلازم تتحوّل للمسار السرّي كمان،
  // وإلا المتصفح يمشي على /admin وياخد 404 بعد كل POST.
  const location = response.headers.get("location");
  if (location && (location === "/admin" || location.startsWith("/admin/"))) {
    const headers = new Headers(response.headers);
    headers.set("location", base + location.slice("/admin".length));
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  const ct = response.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return response;
  try {
    const text = (await response.text())
      .replace(/href="\/admin/g, `href="${base}`)
      .replace(/action="\/admin/g, `action="${base}`);
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    return new Response(text, { status: response.status, headers });
  } catch {
    return response;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * طلب من متصفح على مسار كوكي: لازم يكون جاي من نفس الموقع بالظبط.
 * (المتصفحات بتبعت Origin على كل POST؛ الطلبات اللي من غير Origin — curl وأدوات — مش متأثرة.)
 */
function originBlocked(request, url) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  const value = String(origin).trim();
  if (!value || value === "null") return true;
  let host = "";
  try {
    host = new URL(value).host;
  } catch {
    return true;
  }
  return host !== url.host;
}

function originRejected() {
  return new Response("طلب مرفوض: المصدر مش نفس الموقع.", {
    status: 403,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  // كرون يومي: نسخة احتياطية من كل الجداول، وآخر ٣٠ نسخة بس بتتحفظ.
  async scheduled(event, env, ctx) {
    // هيكل أسعار البيع لكل نموذج بيتظبط من الكورن كمان، فمش محتاجين أي صلاحيات D1 من برّه.
    try {
      const { ensureTargetPricing } = await import("./lib/models.js");
      ctx.waitUntil(ensureTargetPricing(env));
    } catch {}
    // كورن التسخين: بينشّط Apps Script كل ٤ دقايق عشان المستخدم ما يستناش cold start.
    if (event && event.cron === "*/4 * * * *") {
      ctx.waitUntil(warmCodes());
      return;
    }
    // الحذف المؤجل: أي حساب خلصت فترة سماحه بيتمسح نهائي في الكرون اليومي.
    try {
      const { purgeDueAccounts, remindUnverified, purgeUnverified } = await import("./lib/account.js");
      const purged = await purgeDueAccounts(env);
      if (purged) console.log("purged-accounts", purged);
      // تنظيف اللي سجّلوا وعمرهم ما أكّدوا الإيميل: تذكير قبل الحذف بيوم، وحذف بعد المدة.
      const rem = await remindUnverified(env);
      if (rem.candidates) console.log("unverified-reminders", rem.candidates, "sent", rem.sent, "failed", rem.failed);
      const purgedUnverified = await purgeUnverified(env);
      if (purgedUnverified) console.log("purged-unverified", purgedUnverified);
    } catch (err) {
      console.error("purge-failed", err && err.stack ? err.stack : err);
    }
    try {
      const made = await createBackup(env, { reason: "cron" });
      console.log("backup-ok", made.id, made.bytes, "pruned", made.pruned);
    } catch (err) {
      console.error("backup-failed", err && err.stack ? err.stack : err);
    }
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // مفيش سر = مفيش خدمة. بنقفل بدل ما نشتغل بسر افتراضي ضعيف.
    if (!env.SESSION_SECRET) {
      console.error("missing-session-secret");
      return harden(json({ error: { message: "السيرفر مش متظبط.", type: "server_error" } }, 500));
    }
    try {
      // أيقونات الموقع (الفافيكون) — ملفات ثابتة، من غير أي شغل على القاعدة.
      const icon = faviconResponse(url.pathname);
      if (icon) return harden(icon);
      // خطوط الموقع من عندنا — مفيش أي دومين خارجي في الصفحات.
      if (url.pathname === "/assets/fonts.css" && request.method === "GET") {
        const css = await fontsCss();
        if (!css) return new Response("/* no fonts */", { status: 200, headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=300" } });
        return new Response(css, { status: 200, headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=86400" } });
      }
      if (url.pathname === "/assets/font" && request.method === "GET") {
        const file = await fontFile(url.searchParams.get("u"));
        if (file) return harden(file);
        return new Response("", { status: 404 });
      }
      // ملفات الفهرسة والظهور في محركات البحث ومساعدات الذكاء الاصطناعي — نص، من غير حساب.
      if (request.method === "GET" || request.method === "HEAD") {
        const cacheLong = { "cache-control": "public, max-age=600" };
        if (url.pathname === "/robots.txt") {
          return harden(new Response(robotsTxt(), { status: 200, headers: { "content-type": "text/plain; charset=utf-8", ...cacheLong } }));
        }
        if (url.pathname === "/sitemap.xml" || url.pathname === "/llms.txt" || url.pathname === "/llms-full.txt") {
          let models = [];
          try {
            models = (await listModels(env)).map((m) => ({ ...m, freeNow: isFreeNow(m), freeLabel: freeUntilLabel(m) }));
          } catch {
            models = [];
          }
          if (url.pathname === "/sitemap.xml") {
            return harden(new Response(sitemapXml(models), { status: 200, headers: { "content-type": "application/xml; charset=utf-8", ...cacheLong } }));
          }
          const body = url.pathname === "/llms.txt" ? llmsTxt(models) : llmsFullTxt(models);
          return harden(new Response(body, { status: 200, headers: { "content-type": "text/plain; charset=utf-8", ...cacheLong } }));
        }
        if (/^\/google[A-Za-z0-9_-]+\.html$/.test(url.pathname)) {
          const body = await googleVerifyFile(env, url.pathname);
          if (body) return harden(new Response(body + "\n", { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=60" } }));
          return harden(new Response("not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }));
        }
      }
      // توليد كود البوت: same-origin، السيرفر هو اللي بيكلّم جوجل.
      if (url.pathname === "/api/code" && request.method === "GET") {
        // التوليد متوقف: الـAPI بيرجّع نفس رسالة الصفحة بدل أي كود.
        if (!codesEnabled(env)) {
          return harden(json({ ok: false, error: "paused", message: "التوليد متوقف مؤقتًا" }, 503, { "cache-control": "no-store" }));
        }
        const out = await handleCode(request, url, env);
        return harden(json(out.body, out.status, { "cache-control": "no-store" }));
      }
      try {
        await refreshEgpRate(env);
      } catch {}
      // مسارات الـAPI مصادقتها بالمفتاح مش بالكوكي، فحماية CSRF مش بتنطبق عليها.
      if (url.pathname.startsWith("/v1/") || url.pathname.startsWith("/v1beta/")) return harden(await handleApi(request, env, url));
      // حماية CSRF لكل المسارات اللي بتستخدم الكوكي — قبل الدخول والتسجيل كمان.
      if (originBlocked(request, url)) return harden(originRejected());
      const authResponse = await handleAuth(request, env, url, ctx);
      if (authResponse) return harden(await withAdminBase(authResponse, env));
      if (url.pathname === "/health" || url.pathname === "/healthz") {
        const out = { ok: true, app: APP_NAME, brand: BRAND, time: new Date().toISOString() };
        // /health بيفحص القاعدة بس — مفيش أي لمس لأي مزوّد ولا استهلاك توكنز.
        if (url.pathname === "/health") {
          try {
            await env.DB.prepare("SELECT 1 AS ok").first();
            out.db = "ok";
          } catch {
            out.ok = false;
            out.db = "error";
          }
        }
        // حالة البريد بتظهر بس للي معاه رمز الإعداد.
        if (env.SETUP_TOKEN && url.searchParams.get("token") === env.SETUP_TOKEN) {
          const st = mailerStatus(env);
          out.mail = { ready: st.ready, provider: st.provider, from: st.from, replyTo: st.replyTo };
        }
        return harden(json(out, out.ok ? 200 : 503, { "cache-control": "no-store" }));
      }
      return harden(await withAdminBase(await handleWeb(request, env, url), env));
    } catch (err) {
      console.error("unhandled", err && err.stack ? err.stack : err);
      if (url.pathname.startsWith("/v1/") || url.pathname.startsWith("/v1beta/")) {
        return harden(json({ error: { message: "خطأ داخلي في السيرفر.", type: "server_error" } }, 500));
      }
      const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
      console.error("error-ref", ref, url.pathname);
      return harden(
        new Response(errorPage(ref, url.pathname), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        })
      );
    }
  },
};
