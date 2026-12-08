// خطوط الموقع بتتقدم من عندنا بدل ما الصفحة تنادي أي دومين خارجي.
// السيرفر بيجيب CSS الخطوط مرة وبيحفظه في كاش الحافة، والصفحات بتشاور على /assets/fonts.css بس.

const CSS_URL =
  "https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&family=Inter:wght@400;600;700;800&display=swap";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const ALLOWED_HOSTS = new Set(["fonts.gstatic.com"]);

function encodeTarget(url) {
  return btoa(url).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeTarget(v) {
  try {
    const s = String(v || "").replace(/-/g, "+").replace(/_/g, "/");
    return atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  } catch {
    return "";
  }
}

/** CSS الخطوط: بنجيب نسخة جوجل ونستبدل روابط الملفات بمساراتنا. */
export async function fontsCss() {
  try {
    const res = await fetch(CSS_URL, {
      headers: { "user-agent": UA, accept: "text/css,*/*;q=0.1" },
      cf: { cacheTtl: 86400, cacheEverything: true },
    });
    if (!res.ok) return null;
    let css = await res.text();
    css = css.replace(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g, (m, u) => `url(/assets/font?u=${encodeTarget(u)})`);
    return css;
  } catch {
    return null;
  }
}

/** ملف الخط نفسه. بنقبل بس دومين ملفات الخطوط. */
export async function fontFile(u) {
  const target = decodeTarget(u);
  if (!target) return null;
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return null;
  }
  if (!ALLOWED_HOSTS.has(parsed.host)) return null;
  try {
    const res = await fetch(parsed.toString(), {
      headers: { "user-agent": UA },
      cf: { cacheTtl: 2592000, cacheEverything: true },
    });
    if (!res.ok) return null;
    return new Response(res.body, {
      status: 200,
      headers: {
        "content-type": res.headers.get("content-type") || "font/woff2",
        "cache-control": "public, max-age=2592000, immutable",
        "access-control-allow-origin": "*",
      },
    });
  } catch {
    return null;
  }
}
