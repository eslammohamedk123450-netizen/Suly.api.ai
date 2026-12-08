import { all, one, run, newId, nowIso } from "../lib/db.js";
import { hashPassword, generateApiKey, sha256Hex, randomCode } from "../lib/auth.js";
import { html, redirect, readForm, escapeHtml, json } from "../lib/http.js";
import { currentUser, requireUser, handleAuth, sessionCookie, isVerified, bumpSessionEpoch } from "../auth/index.js";
import { cairoDay, dollarsToMicros, egpToMicros, fmtUsd, fmtEgp, fmtEgpAuto, fmtEgpR, usdMicrosToEgp, egpRate, setEgpRate } from "../lib/money.js";
import { completeForUser } from "../lib/complete.js";
import { APP_NAME, EGP_PER_USD, TOPUP_PACKAGES, TOPUP_MIN_EGP, TOPUP_MAX_EGP } from "../config.js";
import { listModels, getModel, listFamilies, createFamily, createModel, isPriced, isFreeNow, freeUntilLabel, targetsByModel, addTargets, moveTarget, toggleTarget, deleteTarget, costMap, saveCost, saveTargetPrices, ensureTargetPricing } from "../lib/models.js";
import { listProviders, listProviderKeys, addProvider, addProviderKey, setProviderKeyStatus, deleteProviderKey, providerById } from "../lib/routing.js";
import { discoverProviderModels, getProviderModelLists } from "../lib/discovery.js";
import { checkAllProviders, checkProviderHealth, providerHealthMap } from "../lib/health.js";
import { applySchema } from "../lib/schema.js";
import { graceDays as accountGraceDays, UNVERIFIED, exemptCutoff } from "../lib/account.js";
import * as pages from "../ui/pages.js";
import * as adminUi from "../ui/admin.js";
import { flashFromUrl } from "../ui/layout.js";
import { freeDailyCap } from "../lib/ratelimit.js";
import { adminPath } from "../lib/adminpath.js";
import { NOTIF_TARGETS, safePath } from "../lib/notif.js";
import { playgroundPage } from "../ui/playground.js";
import { runChatCompletion, streamThrough } from "./api.js";
import { signupOpen, setSignupOpen, ensureUserInvite } from "../lib/invites.js";
import { pendingFor, historyFor, createRequest, cancelRequest, decideRequest, requestFor, attachProof, proofFor, validateProof, methodLabel } from "../lib/topups.js";
import { getPayInfo, savePayInfo } from "../lib/payinfo.js";
import { getIdentity, saveIdentity, withIdentity } from "../lib/identity.js";
import { mailerStatus, sendMail } from "../lib/mailer.js";
import { verifyEmail } from "../ui/emails.js";
import { createBackup, listBackups, backupJson, latestBackup, BACKUP_KEEP } from "../lib/backups.js";
import { issueMoneyToken, consumeMoneyToken } from "../lib/formtoken.js";
import { askAssistant, assistantOptions, quickAnswer, ASSISTANT_SUGGESTIONS } from "../lib/assistant.js";
import { codegenPage } from "../ui/codegen.js";
import { codesPausedPage } from "../ui/codespaused.js";
import { codesEnabled } from "../lib/codes.js";
import { legalPage } from "../ui/legal.js";

// حدود استخدام سولينا: عدّاد في D1 لكل IP (مش في الذاكرة، عشان ما يضيعش مع كل نسخة Worker).
const ASSISTANT_DAILY_CAP = 400;
const ASSISTANT_WINDOW_MS = 3600000;
const ASSISTANT_PER_HOUR = 20;

async function assistantAllow(env, ip) {
  const key = "assistant:" + (ip || "unknown");
  const now = Date.now();
  try {
    const row = await one(env, "SELECT count, window_start FROM rate_limits WHERE key = ?", [key]);
    const start = row ? Date.parse(row.window_start || "") || 0 : 0;
    const fresh = row && now - start < ASSISTANT_WINDOW_MS;
    const count = fresh ? Number(row.count) || 0 : 0;
    if (count >= ASSISTANT_PER_HOUR) return false;
    const startIso = fresh ? row.window_start : new Date(now).toISOString();
    await run(
      env,
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET count = excluded.count, window_start = excluded.window_start`,
      [key, count + 1, startIso]
    );
    return true;
  } catch {
    return true;
  }
}

async function assistantDayGate(env) {
  try {
    const day = cairoDay();
    const row = await one(env, "SELECT value FROM settings WHERE key = 'assistant_count'");
    const [d, n] = String(row?.value || "").split(":");
    const count = d === day ? Number(n) || 0 : 0;
    if (count >= ASSISTANT_DAILY_CAP) return { ok: false };
    await run(env, "INSERT INTO settings (key, value) VALUES ('assistant_count', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [
      `${day}:${count + 1}`,
    ]);
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

/** فك ترميز آمن: قيمة مشفّرة غلط بترجع فاضي بدل ما ترمي 500. */
function dec(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return "";
  }
}

// 404 واحدة لكل المسارات الغلط: نفس البايتات ونفس الكود ومن غير أي صدى للمسار المطلوب،
// عشان الصفحة ماتبقاش وسيلة لمعرفة إن مسار معيّن موجود ولا لأ.
const NOT_FOUND_HTML =
  '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<link rel="icon" href="/favicon.ico" sizes="any">' +
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">' +
  '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">' +
  '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">' +
  "<title>الصفحة مش موجودة</title>" +
  '<style>html,body{margin:0;height:100%;background:#f7f8fc;color:#0f172a;font-family:system-ui,"Segoe UI",Tahoma,sans-serif}' +
  "body{display:flex;align-items:center;justify-content:center;padding:24px}" +
  ".b{text-align:center;max-width:420px}h1{font-size:22px;margin:0 0 10px}p{color:#5b6478;margin:0 0 18px;line-height:1.7}" +
  "a{display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600}</style>" +
  "</head><body><div class=\"b\"><h1>الصفحة مش موجودة</h1><p>الرابط اللي فتحته مش موجود أو اتحرك.</p>" +
  '<a href="/">الرئيسية</a></div></body></html>';

function notFoundPage() {
  return new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

async function requireAdmin(env, request) {
  // أي حد مش أدمن (أو مش مسجل) بياخد 404 عادي — مفيش أي إشارة إن فيه لوحة تحكم.
  const user = await currentUser(env, request);
  if (!user) return { user: null, response: notFoundPage() };
  if (user.status !== "active" || user.role !== "admin") return { user: null, response: notFoundPage() };
  return { user, response: null };
}

async function userStats(env, userId, day) {
  const totals = await one(
    env,
    `SELECT COUNT(*) AS count,
            COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS tokens,
            COALESCE(SUM(cost_micros), 0) AS spend
       FROM requests WHERE user_id = ?`,
    [userId]
  );
  const today = await one(
    env,
    `SELECT COALESCE(SUM(cost_micros), 0) AS spend FROM requests WHERE user_id = ? AND day = ?`,
    [userId, day]
  );
  return { totals, todaySpend: today?.spend || 0 };
}

async function recentRequests(env, userId, limit = 20, offset = 0) {
  return await all(
    env,
    `SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [userId, limit, offset]
  );
}

// صفحة من سجل الطلبات. السجل نفسه مش بيتقص منه حاجة، الفتح هنا بس.
const USAGE_PAGE_SIZE = 25;

function baseUrl(url) {
  return `${url.protocol}//${url.host}`;
}

async function dailySpend(env, userId, days = 7) {
  const since = new Date(Date.now() - (days + 1) * 86400000).toISOString();
  const rows = await all(
    env,
    "SELECT created_at, COALESCE(cost_micros,0) AS cost FROM requests WHERE user_id = ? AND created_at >= ?",
    [userId, since]
  );
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" });
  const byDay = new Map();
  for (const r of rows) {
    const key = fmt.format(new Date(r.created_at));
    byDay.set(key, (byDay.get(key) || 0) + r.cost);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = fmt.format(new Date(Date.now() - i * 86400000));
    out.push({ day: key, spend: byDay.get(key) || 0 });
  }
  return out;
}

/** استهلاك آخر ٧ أيام بالساعة (توقيت القاهرة) من سجل الطلبات الفعلي. */
async function hourlySpend(env, userId, days = 7) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const rows = await all(
    env,
    `SELECT created_at, COALESCE(cost_micros, 0) AS cost,
            COALESCE(prompt_tokens, 0) + COALESCE(completion_tokens, 0) AS tokens
       FROM requests WHERE user_id = ? AND created_at >= ?`,
    [userId, since]
  );
  const stamp = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });
  const buckets = new Map();
  for (const r of rows) {
    const parts = stamp.formatToParts(new Date(r.created_at));
    const pick = (t) => (parts.find((p) => p.type === t) || {}).value || "";
    const hour = String(Number(pick("hour")) % 24).padStart(2, "0");
    const key = `${pick("year")}-${pick("month")}-${pick("day")}T${hour}`;
    const cur = buckets.get(key) || { spend: 0, tokens: 0, count: 0 };
    cur.spend += Number(r.cost) || 0;
    cur.tokens += Number(r.tokens) || 0;
    cur.count += 1;
    buckets.set(key, cur);
  }
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" });
  const out = [];
  for (let d = days - 1; d >= 0; d--) {
    const dayKey = dayFmt.format(new Date(Date.now() - d * 86400000));
    for (let h = 0; h < 24; h++) {
      const key = `${dayKey}T${String(h).padStart(2, "0")}`;
      const b = buckets.get(key) || { spend: 0, tokens: 0, count: 0 };
      out.push({ day: dayKey, hour: h, spend: b.spend, tokens: b.tokens, count: b.count });
    }
  }
  return out;
}

async function renderDashboard(env, request, url, { newKey = null, flash = "" } = {}) {
  const { user } = await requireUser(env, request);
  const day = cairoDay();
  const { totals, todaySpend } = await userStats(env, user.id, day);
  const recent = await recentRequests(env, user.id, 20);
  const daily = await dailySpend(env, user.id);
  const invite = await ensureUserInvite(env, user);
  const keys = await all(
    env,
    "SELECT * FROM api_keys WHERE user_id = ? ORDER BY (status = 'active') DESC, created_at DESC",
    [user.id]
  );
  const month = await one(
    env,
    "SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS tokens FROM requests WHERE user_id = ? AND day LIKE ?",
    [user.id, day.slice(0, 7) + "%"]
  );
  const week = await one(
    env,
    "SELECT COUNT(*) AS c FROM requests WHERE user_id = ? AND created_at >= ?",
    [user.id, new Date(Date.now() - 7 * 86400000).toISOString()]
  );
  const lastTopup = await one(
    env,
    "SELECT amount_egp, credit_micros, decided_at, created_at FROM topup_requests WHERE user_id = ? AND status = 'approved' ORDER BY COALESCE(decided_at, created_at) DESC LIMIT 1",
    [user.id]
  );
  let unread = 0;
  try {
    const u = await one(env, "SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL", [user.id]);
    unread = u ? Number(u.c) || 0 : 0;
  } catch (e) {
    unread = 0;
  }
  return html(
    pages.dashboardPage({
      user,
      keys,
      todaySpend,
      totals,
      recent: recent.slice(0, 5),
      models: await listModels(env),
      daily,
      hourly: await hourlySpend(env, user.id),
      rate: egpRate(),
      baseUrl: baseUrl(url),
      newKey,
      flash,
      monthTokens: month?.tokens || 0,
      weekRequests: week?.c || 0,
      lastTopup,
      unread,
    })
  );
}

/** مدة الصلاحية من الاختيار في الفورم → تاريخ ISO أو null (بدون انتهاء). */
function expiryFromValidity(validity, customDate, current) {
  const v = String(validity || "").trim();
  if (v === "keep") return current || null;
  if (v === "clear" || v === "never" || v === "") return null;
  const days = Number(v);
  if (Number.isFinite(days) && days > 0) return new Date(Date.now() + days * 86400000).toISOString();
  if (v === "custom") {
    const d = String(customDate || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(d + "T23:59:59+02:00").toISOString();
  }
  return current || null;
}

// إظهار المفتاح: sk-suly- + أول حرفين + قناع + آخر ٣ (المنطق في lib/keys.js).
export { maskKey } from "../lib/keys.js";

async function renderKeys(env, request, url, { newKey = null, flash = "" } = {}) {
  const { user } = await requireUser(env, request);
  const keys = await all(
    env,
    `SELECT k.*,
            (SELECT COUNT(*) FROM requests r WHERE r.key_id = k.id) AS request_count,
            (SELECT COALESCE(SUM(cost_micros),0) FROM requests r WHERE r.key_id = k.id) AS spend_micros
       FROM api_keys k
      WHERE k.user_id = ? AND COALESCE(k.status,'active') <> 'deleted'
      ORDER BY (k.status = 'active') DESC, k.created_at DESC`,
    [user.id]
  );
  return html(pages.keysPage({ user, keys, newKey, flash, baseUrl: baseUrl(url) }));
}

export async function handleWeb(request, env, url) {
  let path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  // لوحة التحكم ليها مسار سرّي؛ /admin نفسه مش موجود لأي حد.
  const adminBase = adminPath(env);
  if (!adminBase) {
    // مفيش مسار سرّي متظبط: اللوحة كلها مقفولة.
    if (path === "/admin" || path.startsWith("/admin/")) return notFoundPage();
  } else if (path === adminBase || path.startsWith(adminBase + "/")) {
    path = "/admin" + path.slice(adminBase.length);
  } else if (path === "/admin" || path.startsWith("/admin/")) {
    return notFoundPage();
  }

  const day = cairoDay();

  // ---------- الدخول والتسجيل (موديول الـ auth) ----------
  const authResponse = await handleAuth(request, env, url);
  if (authResponse) return authResponse;

  // ---------- صفحات الحساب محتاجة بريد متأكد ----------
  // قبل كده كان في /v1 و/playground بس اللي بيتأكدوا، فحساب بإيميل مش بتاع صاحبه يقدر يفتح
  // الداشبورد والمفاتيح والشحن ويبعت طلب شحن. دلوقتي كلهم بيروحوا لصفحة التأكيد الأول.
  const VERIFIED_ONLY = ["/dashboard", "/keys", "/billing", "/usage", "/account", "/notifications", "/playground"];
  if (VERIFIED_ONLY.some((p) => path === p || path.startsWith(p + "/"))) {
    const user = await currentUser(env, request);
    if (user && !isVerified(user)) {
      return redirect("/verify?err=" + encodeURIComponent("أكد بريدك الأول — كود التأكيد بيوصلك على الإيميل اللي سجلت بيه."));
    }
  }

  // ---------- الصفحات القانونية (عامة، من غير تسجيل دخول) ----------
  if (method === "GET") {
    const legalKey = { "/terms": "terms", "/privacy": "privacy", "/refunds": "refunds", "/acceptable-use": "acceptable-use", "/security": "security" }[path];
    if (legalKey) {
      const user = await currentUser(env, request);
      return html(legalPage(legalKey, user));
    }
  }

  // ---------- الصفحة الرئيسية ----------
  if (path === "/" && method === "GET") {
    const user = await currentUser(env, request);
    const landingModels = (await listModels(env)).map((m) => ({ ...m, freeNow: isFreeNow(m), freeLabel: freeUntilLabel(m) }));
    return html(pages.landing({ models: landingModels }));
  }

  // ---------- الإعداد الأول ----------
  // صفحة توليد كود البوت: مسار مستقل، مخفي، مش متوصّل بأي صفحة تانية ولا بأي قايمة.
  if (path === "/code-7f3a91" && method === "GET") {
    // التوليد متوقف بمفتاح إعداد: نفس الصفحة بترجع رسالة توقف، ومفيش خانة ولا زرار.
    if (!codesEnabled(env)) {
      return html(codesPausedPage(), 200, {
        "cache-control": "no-store, max-age=0",
        "x-robots-tag": "noindex, nofollow, noarchive",
        "content-security-policy":
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
      });
    }
    return html(codegenPage(), 200, {
      // مفيش كاش خالص: أي تحديث في الصفحة لازم يوصل فورًا.
      "cache-control": "no-store, max-age=0",
      "x-robots-tag": "noindex, nofollow, noarchive",
      // JSONP: Apps Script مش بيدعم CORS، فالسكريبت بييجي من جوجل.
      "content-security-policy":
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    });
  }

  if (path === "/setup") {
    const count = await one(env, "SELECT COUNT(*) AS c FROM users");
    if ((count?.c || 0) > 0) return html(pages.errorPage({ title: "الإعداد اتقفل", message: "فيه حساب موجود بالفعل. استخدم صفحة الدخول." }), 403);
    if (method === "GET") return html(pages.setupPage({}));
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const name = String(form.get("name") || "").trim();
    const token = String(form.get("setup_token") || "");
    if (env.SETUP_TOKEN && token !== env.SETUP_TOKEN) return html(pages.setupPage({ error: "رمز الإعداد غلط." }), 403);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return html(pages.setupPage({ error: "بريد إلكتروني غير صالح." }), 400);
    if (password.length < 10) return html(pages.setupPage({ error: "كلمة المرور لازم ١٠ أحرف على الأقل." }), 400);
    const id = newId("usr_");
    const now = nowIso();
    await run(
      env,
      `INSERT INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', 'active', 0, 0, ?, ?)`,
      [id, email, name, await hashPassword(password), now, now]
    );
    const cookie = await sessionCookie(env, id);
    return redirect("/admin/users?ok=" + encodeURIComponent("تم إنشاء الحساب. اعمل كود دعوة عشان تسجّل مستخدمين."), { "set-cookie": cookie });
  }

  const modelPage = path.match(/^\/models\/([^/]+)$/);
  if (modelPage && method === "GET") {
    // صفحة الموديل عامة: الزائر بيشوف نفس المحتوى العام، والمسجل بيشوف واجهة التطبيق.
    const user = await currentUser(env, request);
    const all = await listModels(env);
    const wanted = dec(modelPage[1]);
    const model = all.find((m) => m.name === wanted) || (await getModel(env, wanted));
    if (!model) return redirect("/models?err=" + encodeURIComponent("الموديل غير موجود"));
    const siblings = all.filter((m) => m.name !== model.name && m.family === model.family);
    return html(pages.modelDetailPage({ user, model, siblings, families: await listFamilies(env), baseUrl: baseUrl(url) }));
  }

  if (path === "/models" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const fams = await listFamilies(env);
    const list = (await listModels(env)).map((m) => ({ ...m, freeNow: isFreeNow(m), freeLabel: freeUntilLabel(m) }));
    const usageRows = await all(env, "SELECT model, COUNT(*) AS count FROM requests GROUP BY model");
    const uses = {};
    for (const row of usageRows) uses[row.model] = Number(row.count) || 0;
    return html(pages.modelsPage({ user, families: fams, models: list, uses }));
  }

  // ---------- المفاتيح ----------
  if (path === "/keys" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const okMsg = url.searchParams.get("ok");
    const errMsg = url.searchParams.get("err");
    const flash = okMsg
      ? `<div class="flash ok">${escapeHtml(okMsg)}</div>`
      : errMsg
        ? `<div class="flash err">${escapeHtml(errMsg)}</div>`
        : "";
    return await renderKeys(env, request, url, { flash });
  }

  if ((path === "/keys/create" || path === "/dashboard/keys" || path === "/dashboard/key") && method === "POST") {
    // الفورم اللي جوه نافذة الإنشاء في صفحة المفاتيح: بيرجع JSON عشان المفتاح يظهر جوه نفس النافذة.
    const inDialog = request.headers.get("x-keys-dialog") === "1";
    const { user, response } = await requireUser(env, request);
    if (response) return inDialog ? json({ ok: false, message: "سجّل دخول الأول عشان تعمل مفتاح." }, 401) : response;
    if (!isVerified(user))
      return inDialog
        ? json({ ok: false, message: "أكد بريدك الأول عشان تقدر تعمل مفتاح." }, 403)
        : redirect("/verify?err=" + encodeURIComponent("أكد بريدك الأول عشان تقدر تعمل مفتاح."));
    const form = await readForm(request);
    const label = String(form.get("label") || "").trim().slice(0, 40);
    if (!label)
      return inDialog ? json({ ok: false, message: "اكتب اسم للمفتاح الأول." }, 400) : redirect("/keys?err=" + encodeURIComponent("اكتب اسم للمفتاح الأول."));
    const capRaw = String(form.get("cap_egp") || "").trim();
    const capNum = capRaw === "" ? 0 : Number(capRaw.replace(/,/g, ""));
    // سقف سالب أو مش رقم بيترفض برسالة واضحة — مايتحوّلش لـ"بدون سقف" بالسكوت.
    if (!Number.isFinite(capNum) || capNum < 0) {
      const msg = "سقف المفتاح لازم يكون رقم صفر أو أكبر (اتركه فاضي = بدون سقف).";
      return inDialog ? json({ ok: false, message: msg }, 400) : redirect("/keys?err=" + encodeURIComponent(msg));
    }
    const capMicros = Math.max(0, egpToMicros(String(capNum)));
    const expiresAt = expiryFromValidity(form.get("validity"), form.get("custom_date"), null);
    const { plain, prefix, last4 } = generateApiKey();
    await run(
      env,
      `INSERT INTO api_keys (id, user_id, key_hash, key_prefix, key_last4, label, status, created_at, cap_micros, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [newId("key_"), user.id, await sha256Hex(plain), prefix, last4, label, nowIso(), capMicros, expiresAt]
    );
    if (inDialog) return json({ ok: true, key: plain, label });
    return await renderKeys(env, request, url, { newKey: plain });
  }

  if (path === "/keys/update" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) return redirect("/keys?err=" + encodeURIComponent("المفتاح مش موجود على حسابك."));
    const capRaw = String(form.get("cap_egp") || "").trim();
    const capNum = capRaw === "" ? 0 : Number(capRaw.replace(/,/g, ""));
    if (!Number.isFinite(capNum) || capNum < 0) {
      return redirect("/keys?err=" + encodeURIComponent("سقف المفتاح لازم يكون رقم صفر أو أكبر (اتركه فاضي = بدون سقف)."));
    }
    const capMicros = Math.max(0, egpToMicros(String(capNum)));
    const expiresAt = expiryFromValidity(form.get("validity"), form.get("custom_date"), target.expires_at || null);
    await run(env, "UPDATE api_keys SET cap_micros = ?, expires_at = ? WHERE id = ? AND user_id = ?", [
      capMicros,
      expiresAt,
      id,
      user.id,
    ]);
    return redirect("/keys?ok=" + encodeURIComponent("المفتاح اتحدّث."));
  }

  if (path === "/keys/delete" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) return redirect("/keys?err=" + encodeURIComponent("المفتاح مش موجود على حسابك."));
    await run(env, "UPDATE api_keys SET status = 'deleted' WHERE id = ? AND user_id = ?", [id, user.id]);
    return redirect("/keys?ok=" + encodeURIComponent(`المفتاح "${target.label || maskKey(target)}" اتحذف.`));
  }

  if (path === "/keys/rename" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const label = String(form.get("label") || "").trim().slice(0, 40);
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) return redirect("/keys?err=" + encodeURIComponent("المفتاح مش موجود على حسابك."));
    await run(env, "UPDATE api_keys SET label = ? WHERE id = ? AND user_id = ?", [label || "مفتاح", id, user.id]);
    return redirect("/keys?ok=" + encodeURIComponent("اسم المفتاح اتحدّث."));
  }

  if ((path === "/keys/revoke" || path === "/dashboard/keys/revoke") && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) return redirect("/keys?ok=" + encodeURIComponent("المفتاح مش موجود على حسابك."));
    await run(env, "UPDATE api_keys SET status = 'disabled' WHERE id = ? AND user_id = ?", [id, user.id]);
    return redirect("/keys?ok=" + encodeURIComponent(`المفتاح "${target.label || maskKey(target)}" اتوقف نهائيًا.`));
  }

  // إيقاف مؤقت / رجوع: المفتاح وسجله بيفضلوا زي ما هما، والباسورد السري مش بيتغير.
  if ((path === "/keys/pause" || path === "/keys/resume") && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) return redirect("/keys?err=" + encodeURIComponent("المفتاح مش موجود على حسابك."));
    const pausing = path === "/keys/pause";
    if (pausing && target.status !== "active") return redirect("/keys?err=" + encodeURIComponent("المفتاح ده مش شغال أصلاً."));
    if (!pausing && target.status !== "paused") return redirect("/keys?err=" + encodeURIComponent("المفتاح ده مش موقوف مؤقتًا."));
    await run(env, "UPDATE api_keys SET status = ? WHERE id = ? AND user_id = ?", [pausing ? "paused" : "active", id, user.id]);
    return redirect("/keys?ok=" + encodeURIComponent(pausing
      ? `المفتاح "${target.label || maskKey(target)}" اتوقف مؤقتًا. تقدر ترجّعه في أي وقت.`
      : `المفتاح "${target.label || maskKey(target)}" رجع شغال.`));
  }

  // ---------- الحساب ----------
  if (path === "/account" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    let notifCount = 0;
    try {
      const u = await one(env, "SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL", [user.id]);
      notifCount = u ? Number(u.c) || 0 : 0;
    } catch (e) {
      notifCount = 0;
    }
    return html(
      pages.accountPage({
        user,
        notifCount,
        flash: url.searchParams.get("ok")
          ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>`
          : url.searchParams.get("err")
            ? `<div class="flash err">${escapeHtml(url.searchParams.get("err"))}</div>`
            : "",
      })
    );
  }

  if (path === "/account/name" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const name = String(form.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (name.length < 2) return redirect("/account?err=" + encodeURIComponent("الاسم لازم يكون حرفين على الأقل."));
    await run(env, "UPDATE users SET name = ?, updated_at = ? WHERE id = ?", [name, nowIso(), user.id]);
    return redirect("/account?ok=" + encodeURIComponent("اتحفظ الاسم."));
  }

  // ---------- الإشعارات ----------
  if (path === "/notifications" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    let items = [];
    try {
      items = await all(env, "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", [user.id]);
    } catch (e) {
      items = [];
    }
    const unread = items.filter((n) => !n.read_at).length;
    return html(
      pages.notificationsPage({
        user,
        items,
        unread,
        flash: url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : "",
      })
    );
  }

  if (path === "/notifications/read" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "").trim();
    // الجرس بيبعت الطلب بـfetch عشان يعلّم مقروء من غير ما يسيب الصفحة.
    const fromPanel = String(request.headers.get("x-requested-with") || "").toLowerCase() === "fetch";
    try {
      if (form.get("all")) {
        await run(env, "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", [nowIso(), user.id]);
      } else if (id) {
        await run(env, "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL", [nowIso(), id, user.id]);
      }
    } catch (e) {
      console.log("notif read", e && e.message);
    }
    if (fromPanel) return json({ ok: true });
    return redirect("/notifications");
  }

  // ---------- الرصيد والشحن ----------
  if (path === "/billing" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const { todaySpend } = await userStats(env, user.id, day);
    const pending = await pendingFor(env, user.id);
    const history = await historyFor(env, user.id, 8);
    return html(
      pages.billingPage({
        user,
        todaySpend,
        packages: TOPUP_PACKAGES,
        pending,
        history,
        // بيانات التحويل (رقم المحفظة واسم صاحبها) بتظهر بس لحساب بريده متأكد.
        payInfo: user.email_verified_at ? await getPayInfo(env) : {},
        identity: await getIdentity(env),
        flash: flashFromUrl(url),
      })
    );
  }

  // طلب شحن كامل من النافذة: مبلغ + طريقة + رقم + صورة الإيصال في خطوة واحدة.
  if (path === "/billing/topup/submit" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const raw = String(form.get("proof") || "");
    if (!raw || !raw.startsWith("data:image/")) {
      return redirect("/billing?err=" + encodeURIComponent("صورة التحويل إجبارية — اختار صورة الأول."));
    }
    // الإيصال بيتفحص (حجم + نوع من البايتات) قبل إنشاء الطلب: طلب فاشل ما بيسيبش طلب شحن معلّق.
    const proofCheck = validateProof(raw);
    if (!proofCheck.ok) return redirect("/billing?err=" + encodeURIComponent(proofCheck.error));
    const result = await createRequest(env, user, {
      egp: form.get("amount"),
      method: form.get("method") || "wallet",
      sender: form.get("sender"),
      note: form.get("note"),
    });
    if (!result.ok) return redirect("/billing?err=" + encodeURIComponent(result.error));
    const out = await attachProof(env, user.id, result.id, { data: raw });
    if (!out.ok) return redirect("/billing?err=" + encodeURIComponent(out.error));
    return redirect("/billing?ok=" + encodeURIComponent("وصل طلبك وصورة التحويل، والرصيد بيتضاف بعد المراجعة."));
  }

  if (path === "/billing/topup" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const result = await createRequest(env, user, {
      egp: form.get("amount"),
      method: form.get("method"),
      sender: form.get("sender"),
      note: form.get("note"),
    });
    if (!result.ok) return redirect("/billing?err=" + encodeURIComponent(result.error));
    return redirect(`/billing/topup/${encodeURIComponent(result.id)}?ok=` + encodeURIComponent("تم تسجيل الطلب. حوّل المبلغ وارفع الإيصال."));
  }

  const transferPage = path.match(/^\/billing\/topup\/([^/]+)$/);
  if (transferPage && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const req = await requestFor(env, user.id, dec(transferPage[1]));
    if (!req) return redirect("/billing?err=" + encodeURIComponent("الطلب مش موجود."));
    return html(
      pages.topupTransferPage({
        user,
        req,
        payInfo: user.email_verified_at ? await getPayInfo(env) : {},
        flash: flashFromUrl(url),
      })
    );
  }

  const proofUpload = path.match(/^\/billing\/topup\/([^/]+)\/proof$/);
  if (proofUpload && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const id = dec(proofUpload[1]);
    const form = await readForm(request);
    const raw = String(form.get("proof") || "");
    const out = await attachProof(env, user.id, id, { data: raw });
    return redirect(
      `/billing/topup/${encodeURIComponent(id)}?` +
        (out.ok ? "ok=" + encodeURIComponent("وصل الإيصال. الطلب جاري المراجعة.") : "err=" + encodeURIComponent(out.error))
    );
  }

  if (path === "/billing/topup/cancel" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const done = await cancelRequest(env, user.id, String(form.get("ref") || form.get("id") || ""));
    return redirect(
      done
        ? "/billing?ok=" + encodeURIComponent("تم إلغاء طلب الشحن.")
        : "/billing?err=" + encodeURIComponent("مفيش طلب معلق بالرقم ده.")
    );
  }

  // ---------- لوحة المستخدم ----------
  if (path === "/dashboard") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    if (user.status !== "active") return html(pages.errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الدعم.", user }), 403);
    const okMsg = url.searchParams.get("ok");
    const errMsg = url.searchParams.get("err");
    const flash = okMsg
      ? `<div class="flash ok">${escapeHtml(okMsg)}</div>`
      : errMsg
        ? `<div class="flash err">${escapeHtml(errMsg)}</div>`
        : "";
    return await renderDashboard(env, request, url, { flash });
  }

  if (path === "/usage") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const { totals, todaySpend } = await userStats(env, user.id, day);
    const totalRequests = Number(totals?.count || 0);
    const totalPages = Math.max(1, Math.ceil(totalRequests / USAGE_PAGE_SIZE));
    const asked = Number(url.searchParams.get("p")) || 1;
    const page = Math.min(totalPages, Math.max(1, Math.trunc(asked)));
    const recent = await recentRequests(env, user.id, USAGE_PAGE_SIZE, (page - 1) * USAGE_PAGE_SIZE);
    const byModel = await all(
      env,
      `SELECT model, COUNT(*) AS count, SUM(prompt_tokens + completion_tokens) AS tokens, SUM(cost_micros) AS spend
         FROM requests WHERE user_id = ? GROUP BY model ORDER BY spend DESC`,
      [user.id]
    );
    return html(pages.usagePage({ user, totals, todaySpend, recent, byModel, page, totalPages, totalRequests, pageSize: USAGE_PAGE_SIZE }));
  }

  // ---------- تجربة النماذج ----------
  if (path === "/playground" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    if (user.status !== "active") return html(pages.errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الدعم.", user }), 403);
    const rate = egpRate(env);
    const { todaySpend } = await userStats(env, user.id, day);
    const activeKey = await one(
      env,
      "SELECT id FROM api_keys WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1",
      [user.id]
    );
    const list = (await listModels(env)).map((m) => ({
      ...m,
      priced: isPriced(m),
      freeNow: isFreeNow(m),
      freeLabel: freeUntilLabel(m),
      priceInEgp: isPriced(m) && Number.isFinite(m.price_in_egp) ? `${m.price_in_egp.toFixed(2)} ج.م` : "",
      priceOutEgp: isPriced(m) && Number.isFinite(m.price_out_egp) ? `${m.price_out_egp.toFixed(2)} ج.م` : "",
    }));
    return html(
      playgroundPage({
        user,
        models: list,
        rate,
        hasKey: Boolean(activeKey),
        todaySpend,
        balanceEgp: fmtEgpR(user.balance_micros, rate),
      })
    );
  }

  if (path === "/playground/chat" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return json({ error: { message: "لازم تسجل دخول الأول.", type: "authentication_error", code: "not_logged_in", param: null } }, 401);
    if (user.status !== "active") return json({ error: { message: "الحساب موقوف. كلم الدعم.", type: "permission_error", code: "account_disabled", param: null } }, 403);
    const key = await one(
      env,
      "SELECT id FROM api_keys WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1",
      [user.id]
    );
    if (!key) return json({ error: { message: "محتاج تعمل مفتاح API الأول عشان تجرب من هنا.", type: "invalid_request_error", code: "no_api_key", param: null } }, 409);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: { message: "الجسم لازم يكون JSON صالح.", type: "invalid_request_error", code: "invalid_json", param: null } }, 400);
    }
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (!messages.length) return json({ error: { message: "اكتب رسالة الأول.", type: "invalid_request_error", code: "invalid_messages", param: null } }, 400);
    if (messages.length > 40) return json({ error: { message: "المحادثة طويلة أكتر من اللازم — امسح المحادثة وابدأ من جديد.", type: "invalid_request_error", code: "conversation_too_long", param: null } }, 400);
    for (const m of messages) {
      if (typeof m?.content === "string" && m.content.length > 8000) {
        return json({ error: { message: "الرسالة طويلة أكتر من ٨٠٠٠ حرف.", type: "invalid_request_error", code: "message_too_long", param: null } }, 400);
      }
    }
    const clean = messages.map((m) => ({
      role: m?.role === "assistant" ? "assistant" : "user",
      content: typeof m?.content === "string" ? m.content : String(m?.content ?? ""),
    }));

    // نفس مسار /v1/chat/completions بالظبط — بمفتاح المستخدم الشغال، فالاستهلاك بيتسجل عليه.
    const result = await runChatCompletion(env, user, key.id, { model: body?.model, messages: clean });
    const payload = result.payload;
    if (result.status === 200 && result.meta) {
      const rate = egpRate(env);
      const hasPrice = isPriced(await getModel(env, body?.model));
      payload.playground = {
        unpriced: !hasPrice,
        cost_egp: hasPrice ? fmtEgpR(result.meta.cost, rate) : "",
        balance_egp: fmtEgpR(result.meta.balance, rate),
      };
    }
    return json(payload, result.status);
  }

  // ---------- سولينا، مساعدة المنصة ----------
  if (path === "/assistant/chat" && method === "POST") {
    const user = await currentUser(env, request);
    const role = user && user.role === "admin" ? "admin" : user ? "user" : "guest";
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const question = String(body?.question ?? "").trim();
    if (question.length < 2) return json({ ok: false, message: "اكتب سؤالك الأول." }, 400);
    if (question.length > 500) return json({ ok: false, message: "السؤال طويل شوية. اختصره وابعت تاني." }, 400);
    // الذاكرة ٥ دقايق بس: لو آخر نشاط أقدم من كده، المحادثة بتبدأ من الأول.
    const MEMORY_MS = 5 * 60 * 1000;
    const lastTs = Number(body?.history_ts) || 0;
    const fresh = lastTs > 0 && Date.now() - lastTs <= MEMORY_MS;
    const history = fresh && Array.isArray(body?.history) ? body.history.slice(-6) : [];

    // رد فوري من غير موديل: أسئلة شائعة أو سؤال برّه المنصة.
    const quick = quickAnswer(question, role, { hasHistory: history.length > 0 });
    if (quick) {
      console.log("solina-quick", quick.id, quick.source);
      return json({ ok: true, answer: quick.text, link: quick.link || null, source: quick.source, memory: history.length });
    }

    // المسار اللي بيروح للموديل محتاج جلسة مسجلة (الردود السريعة فوق مش محتاجة).
    if (!user) return json({ ok: false, message: "سجّل دخول الأول عشان سولينا تجاوب على الأسئلة دي." }, 401);
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
    if (!(await assistantAllow(env, ip))) return json({ ok: false, message: "الأسئلة كتير في وقت قصير. جرّب بعد شوية أو ابعت للدعم." });
    const gate = await assistantDayGate(env);
    if (!gate.ok) return json({ ok: false, message: "سولينا مشغولة جدًا دلوقتي. جرّب بعد شوية أو ابعت للدعم." });

    const out = await askAssistant(env, { question, history, role });
    if (!out.ok) {
      console.log("assistant-fail", out.reason, out.detail || "");
      // مفيش موديل شغال: بنقول إن المساعد مشغول ونقترح أسئلة بتترد من الكاش على طول — من غير أي تفاصيل تقنية.
      const message =
        out.reason === "not_configured"
          ? "سولينا مش جاهزة للحظة دي — جرّب تاني بعد شوية."
          : "سولينا مشغولة شوية دلوقتي — جرّب تاني بعد لحظة. وفي الوقت ده أقدر أجاوبك على طول في الأسئلة دي:";
      return json({ ok: false, message, suggestions: ASSISTANT_SUGGESTIONS, busy: true });
    }
    return json({ ok: true, answer: out.text, link: out.link || null, source: "model", memory: history.length });
  }

  // ---------- التوثيق ----------
  if (path === "/guide" && method === "GET") {
    const user = await currentUser(env, request);
    return html(pages.guidePage({ user, models: await listModels(env) }));
  }

  if (path === "/docs") {
    const user = await currentUser(env, request);
    const docsModels = (await listModels(env)).map((m) => ({ ...m, freeNow: isFreeNow(m), freeLabel: freeUntilLabel(m) }));
    return html(pages.docsPage({ user, models: docsModels, baseUrl: baseUrl(url) }));
  }

  // ---------- الدعم والمساعدة ----------
  if (path === "/support" && method === "GET") {
    const user = await currentUser(env, request);
    return html(pages.supportPage({ user }));
  }

  if ((path === "/help" || path.startsWith("/help/")) && method === "GET") {
    const user = await currentUser(env, request);
    const slug = path === "/help" ? "" : path.slice("/help/".length).replace(/\/+$/, "");
    if (!slug) return html(pages.helpIndexPage({ user }));
    const article = pages.helpArticlePage({ slug, user, models: await listModels(env), baseUrl: baseUrl(url) });
    if (!article) return html(pages.errorPage({ title: "الصفحة مش موجودة", message: "المقال ده مش موجود. شوف فهرس المساعدة.", user }), 404);
    return html(article);
  }

  // ---------- الأدمن ----------
  // فحص المزوّدين كـJSON للأدمن: ?run=1 بينفّذ الفحص (GET على قائمة الموديلات + الرصيد، من غير أي توكنز).
  if (path === "/admin/health/providers" && method === "GET") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const run = url.searchParams.get("run") === "1";
    if (run) await checkAllProviders(env);
    const map = await providerHealthMap(env);
    const providers = (await listProviders(env)).map((p) => {
      const h = map[p.id] || null;
      const latest = h && h.latest ? h.latest : null;
      return {
        id: p.id,
        name: p.name,
        base_url: p.base_url,
        ok: latest ? Number(latest.ok) === 1 : null,
        code: latest ? latest.code : "",
        error: latest ? latest.error : "",
        http_status: latest ? latest.http_status : 0,
        models_count: latest ? latest.models_count : 0,
        balance: latest ? latest.balance : "",
        checked_at: latest ? latest.checked_at : "",
        state_since: h ? h.since : "",
        runtime_error: h && h.runtimeError ? { upstream: h.runtimeError.upstream, error: h.runtimeError.last_error, at: h.runtimeError.last_error_at } : null,
        history: h
          ? h.history.map((r) => ({ ok: Number(r.ok) === 1, code: r.code, http_status: r.http_status, models_count: r.models_count, balance: r.balance, ms: r.ms, checked_at: r.checked_at }))
          : [],
      };
    });
    return json({ ok: true, ran: run, tokens_used: 0, providers }, 200, { "cache-control": "no-store" });
  }

  const ADMIN_GETS = ["/admin", "/admin/users", "/admin/models", "/admin/providers", "/admin/topups", "/admin/usage", "/admin/codes", "/admin/settings", "/admin/backups", "/admin/notifications"];
  const adminUserMatch = path.match(/^\/admin\/users\/([^/]+)$/);
  if (method === "GET" && (ADMIN_GETS.includes(path) || adminUserMatch)) {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const today = cairoDay();
    const section = adminUserMatch ? "user" : path === "/admin" ? "overview" : path.split("/")[2];
    const flash = url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : url.searchParams.get("err") ? `<div class="flash err">${escapeHtml(url.searchParams.get("err"))}</div>` : "";
    const newInvite = url.searchParams.get("invite") || null;

    const users = await all(
      env,
      `SELECT u.*,
              (SELECT COUNT(*) FROM requests r WHERE r.user_id = u.id) AS request_count,
              (SELECT COALESCE(SUM(cost_micros), 0) FROM requests r WHERE r.user_id = u.id) AS total_spend,
              (SELECT COALESCE(SUM(cost_micros), 0) FROM requests r WHERE r.user_id = u.id AND r.day = ?) AS today_spend,
              (SELECT MAX(created_at) FROM requests r WHERE r.user_id = u.id) AS last_used
         FROM users u ORDER BY u.created_at ASC`,
      [today]
    );
    // الحسابات المحذوفة ليها قسم لوحده، والقايمة الأساسية فيها الحسابات الشغالة بس.
    const liveUsers = users.filter((u) => u.status !== "deleted");
    const deletedUsers = users.filter((u) => u.status === "deleted");
    const totals = {
      users: liveUsers.length,
      requests: users.reduce((a, u) => a + (u.request_count || 0), 0),
      spend: users.reduce((a, u) => a + (u.total_spend || 0), 0),
      balances: users.reduce((a, u) => a + (u.balance_micros || 0), 0),
    };

    // حساب المالك = أول أدمن اتفتح على المنصة (حساب سولي نفسه) — بيتعلّم ببادج «مالك».
    const ownerRow = await one(env, "SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1");
    const ownerId = ownerRow ? ownerRow.id : "";

    // بحث في قائمة المستخدمين بالاسم أو البريد (بيشتغل في القايمة وفي المحذوفة).
    const userQuery = String(url.searchParams.get("q") || "").trim();
    const matchUser = (u) => {
      const q = userQuery.toLowerCase();
      return String(u.name || "").toLowerCase().includes(q) || String(u.email || "").toLowerCase().includes(q);
    };
    const userTab = String(url.searchParams.get("tab") || "") === "deleted" ? "deleted" : "live";
    const unverifiedExempt = await exemptCutoff(env);
    // آخر يوم مستثنى (للعرض): اللحظة اللي قبل بداية القاعدة بيوم واحد.
    const unverifiedExemptDay = new Date(Date.parse(unverifiedExempt) - 1).toISOString().slice(0, 10);
    const usersFiltered = userQuery ? liveUsers.filter(matchUser) : liveUsers;
    const deletedFiltered = userQuery ? deletedUsers.filter(matchUser) : deletedUsers;

    let familyList = [], modelList = [], providerList = [], providerKeys = {}, providerHealth = {}, invites = [], topups = [], log = [];
    let openSignup = false, series = [], target = null, targetRequests = [], targetKeys = 0, targetKeyList = [];
    let targetTopModels = [], targetSpend = [], targetLastRequest = null;
    const filterUser = url.searchParams.get("user") || "";
    const filterModel = url.searchParams.get("model") || "";

    let targetMap = {}, keyChoices = [], costList = {};
    if (section === "models" || section === "providers") {
      providerList = providerList.length ? providerList : await listProviders(env);
      for (const p of providerList) if (!providerKeys[p.id]) providerKeys[p.id] = await listProviderKeys(env, p.id);
      for (const p of providerList) {
        for (const k of providerKeys[p.id] || []) {
          keyChoices.push({ id: k.id, label: k.label || "مفتاح", key_hint: k.key_hint || "", status: k.status, provider_id: p.id, provider_name: p.name });
        }
      }
    }
    if (section === "models") {
      // أسعار البيع لكل نموذج: الهيكل والبذر بيحصلوا هنا أول مرة، من غير أي صلاحيات D1 من برّه.
      try {
        await ensureTargetPricing(env);
      } catch {}
      modelList = await listModels(env, { includeDisabled: true });
      familyList = await listFamilies(env);
      targetMap = await targetsByModel(env);
      costList = await costMap(env);
    }
    if (section === "providers") {
      providerList = await listProviders(env);
      for (const p of providerList) providerKeys[p.id] = await listProviderKeys(env, p.id);
      modelList = await listModels(env, { includeDisabled: true });
      providerHealth = await providerHealthMap(env);
    }
    if (section === "codes") {
      invites = await all(env, "SELECT * FROM invite_codes ORDER BY created_at DESC LIMIT 30");
      openSignup = await signupOpen(env);
    }
    if (section === "topups") {
      try {
        topups = await all(env, "SELECT t.*, u.email FROM topup_requests t LEFT JOIN users u ON u.id = t.user_id ORDER BY (t.status = 'pending') DESC, t.created_at DESC LIMIT 30");
      } catch (e) { topups = []; }
    }
    let assistant = null, identity = null, identityBlocks = [], freeCap = 300, googleVerify = "";
    if (section === "settings") {
      assistant = await assistantOptions(env);
      identity = await getIdentity(env);
      freeCap = await freeDailyCap(env);
      try {
        const gv = await one(env, "SELECT value FROM settings WHERE key = 'google_site_verification'");
        googleVerify = String(gv?.value || "");
      } catch (e) {
        googleVerify = "";
      }
      try {
        identityBlocks = await all(env, "SELECT * FROM identity_blocks ORDER BY created_at DESC LIMIT 20");
      } catch (e) {
        identityBlocks = [];
      }
    }
    let backupList = [], lastBackup = null, providerModelLists = {};
    if (section === "providers" || section === "models") providerModelLists = await getProviderModelLists(env);
    if (section === "backups") {
      try {
        backupList = await listBackups(env, BACKUP_KEEP);
        lastBackup = await latestBackup(env);
      } catch (e) {
        backupList = [];
      }
    }
    let notifList = [];
    if (section === "notifications") {
      try {
        notifList = await all(
          env,
          "SELECT n.*, u.email FROM notifications n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.created_at DESC LIMIT 30"
        );
      } catch (e) {
        notifList = [];
      }
    }
    if (section === "usage") {
      const clauses = [], params = [];
      if (filterUser) { clauses.push("u.email LIKE ?"); params.push(`%${filterUser}%`); }
      if (filterModel) { clauses.push("r.model LIKE ?"); params.push(`%${filterModel}%`); }
      log = await all(
        env,
        `SELECT r.created_at, r.model, r.prompt_tokens, r.completion_tokens, r.cost_micros, r.status, r.user_id, u.email,
                r.target_label, r.target_cost_micros, r.attempts
           FROM requests r LEFT JOIN users u ON u.id = r.user_id ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""} ORDER BY r.created_at DESC LIMIT 60`,
        params
      );
    }
    if (section === "overview") {
      const days = [];
      const base = new Date(today + "T00:00:00Z");
      for (let i = 6; i >= 0; i--) {
        const d = new Date(base.getTime() - i * 86400000);
        days.push(d.toISOString().slice(0, 10));
      }
      let rows = [];
      try {
        rows = await all(env, "SELECT day, created_at FROM requests ORDER BY created_at DESC LIMIT 500");
      } catch (e) { rows = []; }
      const map = new Map();
      for (const r of rows) {
        const key = String(r.day || r.created_at || "").slice(0, 10);
        map.set(key, (map.get(key) || 0) + 1);
      }
      for (const d of days) series.push({ label: d.slice(5), requests: map.get(d) || 0 });
    }
    let moneyToken = "";
    if (adminUserMatch) {
      const id = dec(adminUserMatch[1]);
      target = await one(
        env,
        `SELECT u.*,
                (SELECT COUNT(*) FROM requests r WHERE r.user_id = u.id) AS request_count,
                (SELECT COALESCE(SUM(cost_micros), 0) FROM requests r WHERE r.user_id = u.id) AS total_spend,
                (SELECT COALESCE(SUM(cost_micros), 0) FROM requests r WHERE r.user_id = u.id AND r.day = ?) AS today_spend
           FROM users u WHERE u.id = ?`,
        [today, id]
      );
      if (!target) return redirect("/admin/users?err=" + encodeURIComponent("المستخدم غير موجود"));
      targetRequests = await all(env, "SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [id]);
      moneyToken = await issueMoneyToken(env, admin.id, "balance");
      const k = await one(env, "SELECT COUNT(*) AS c FROM api_keys WHERE user_id = ?", [id]);
      targetKeys = k ? k.c : 0;
      targetKeyList = await all(
        env,
        `SELECT k.*, (SELECT COUNT(*) FROM requests r WHERE r.key_id = k.id) AS request_count
           FROM api_keys k WHERE k.user_id = ? AND COALESCE(k.status,'active') <> 'deleted'
          ORDER BY (k.status = 'active') DESC, k.created_at DESC`,
        [id]
      );
      targetTopModels = await all(
        env,
        `SELECT model, COUNT(*) AS n, COALESCE(SUM(cost_micros), 0) AS spend,
                COALESCE(SUM(COALESCE(prompt_tokens,0) + COALESCE(completion_tokens,0)), 0) AS tokens
           FROM requests WHERE user_id = ? GROUP BY model ORDER BY n DESC LIMIT 6`,
        [id]
      );
      targetSpend = await all(
        env,
        `SELECT day, COUNT(*) AS n, COALESCE(SUM(cost_micros), 0) AS spend
           FROM requests WHERE user_id = ? AND day IS NOT NULL GROUP BY day ORDER BY day DESC LIMIT 14`,
        [id]
      );
      targetLastRequest = await one(env, "SELECT created_at FROM requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [id]);
    }

    return html(
      adminUi.adminPage({
        admin, section, users: usersFiltered, deletedUsers: deletedFiltered, userTab, liveTotal: liveUsers.length, deletedTotal: deletedUsers.length, unverifiedDays: UNVERIFIED.deleteAfterDays, unverifiedRemind: UNVERIFIED.remindBeforeDays, unverifiedExemptDay, userQuery, ownerId, invites, totals, flash, newInvite, open: openSignup,
        families: familyList, models: modelList, providers: providerList, providerKeys, topups, log,
        payInfo: await getPayInfo(env),
        series, target, targetRequests, targetKeys, targetKeyList, targetTopModels, targetSpend, targetLastRequest, filterUser, filterModel, providerModels: providerModelLists, providerHealth,
        mailer: mailerStatus(env), backups: backupList, lastBackup, keepBackups: BACKUP_KEEP,
        assistant, identity, identityBlocks, freeCap, googleVerify, targets: targetMap, keys: keyChoices, costs: costList,
        moneyToken, graceDays: await accountGraceDays(env),
        addKey: url.searchParams.get("addkey") || "", addModel: url.searchParams.get("model") || "",
        notifList,
      })
    );
  }

  if ((path === "/admin/keys/pause" || path === "/admin/keys/resume") && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const row = await one(env, "SELECT * FROM api_keys WHERE id = ?", [id]);
    if (!row) return redirect("/admin/users?err=" + encodeURIComponent("المفتاح مش موجود."));
    const pausing = path === "/admin/keys/pause";
    await run(env, "UPDATE api_keys SET status = ? WHERE id = ?", [pausing ? "paused" : "active", id]);
    return redirect(`/admin/users/${row.user_id}?ok=` + encodeURIComponent(pausing
      ? `المفتاح "${row.label || maskKey(row)}" اتوقف مؤقتًا.`
      : `المفتاح "${row.label || maskKey(row)}" رجع شغال.`));
  }

  if (path === "/admin/backups/create" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    // قفل دقيقة: الضغط المتكرر مايعملش نسخة كل مرة.
    try {
      const last = await latestBackup(env);
      const madeAt = Date.parse(last?.created_at || "") || 0;
      if (madeAt && Date.now() - madeAt < 60 * 1000) {
        return redirect("/admin/backups?ok=" + encodeURIComponent("فيه نسخة جديدة اتعملت من أقل من دقيقة — استنى شوية قبل ما تعمل واحدة تانية."));
      }
    } catch {}
    try {
      const made = await createBackup(env, { reason: "manual" });
      return redirect("/admin/backups?ok=" + encodeURIComponent(`تم عمل نسخة (${Math.round(made.bytes / 1024)} ك.ب).`));
    } catch (err) {
      return redirect("/admin/backups?err=" + encodeURIComponent("النسخة فشلت: " + (err && err.message ? err.message : "خطأ")));
    }
  }

  const backupMatch = path.match(/^\/admin\/backups\/([^/]+)$/);
  if (backupMatch && method === "GET") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const found = await backupJson(env, dec(backupMatch[1]));
    if (!found) return redirect("/admin/backups?err=" + encodeURIComponent("النسخة مش موجودة."));
    const stamp = String(found.meta.created_at || "").replace(/[:.]/g, "-");
    return new Response(found.json, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="suly-backup-${stamp}.json"`,
        "cache-control": "no-store",
      },
    });
  }

  // سلسلة سولينا ثابتة في الكود (مجاني ثم Nova) — المسار ده مبقاش بيحفظ أي اختيار.
  if (path === "/admin/settings/assistant" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    return redirect("/admin/settings?ok=" + encodeURIComponent("سلسلة سولينا ثابتة في كود المساعد: موديلات مجانية ثم Nova."));
  }

  if (path === "/admin/settings/grace-days" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const n = Number(String(form.get("days") || "").replace(/[^0-9]/g, ""));
    if (!Number.isFinite(n) || n < 1 || n > 365) {
      return redirect("/admin/settings?err=" + encodeURIComponent("فترة السماح لازم تكون رقم بين ١ و٣٦٥ يوم."));
    }
    await run(env, "INSERT INTO settings (key, value) VALUES ('delete_grace_days', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [String(n)]);
    return redirect("/admin/settings?ok=" + encodeURIComponent(`اتحفظت فترة السماح قبل الحذف النهائي: ${n} يوم`));
  }

  if (path === "/admin/settings/freecap" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const n = Number(String(form.get("cap") || "").replace(/[^0-9]/g, ""));
    if (!Number.isFinite(n) || n < 1 || n > 100000) {
      return redirect("/admin/settings?err=" + encodeURIComponent("السقف لازم يكون رقم بين ١ و١٠٠٠٠٠."));
    }
    await run(env, "INSERT INTO settings (key, value) VALUES ('free_daily_cap', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [String(n)]);
    return redirect("/admin/settings?ok=" + encodeURIComponent(`اتحفظ سقف الموديل المجاني: ${n} طلب في اليوم`));
  }

  if (path === "/admin/settings/google" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const raw = String(form.get("code") || "").trim();
    const code = raw
      .replace(/^google-site-verification=/i, "")
      .replace(/^google/i, "")
      .replace(/\.html$/i, "")
      .replace(/[^A-Za-z0-9_-]/g, "");
    if (raw && !code) {
      return redirect("/admin/settings?err=" + encodeURIComponent("الكود مش مقروء. الزق الكود بس (حروف وأرقام وشرطات)."));
    }
    await run(env, "INSERT INTO settings (key, value) VALUES ('google_site_verification', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [code]);
    return redirect(
      "/admin/settings?ok=" +
        encodeURIComponent(code ? `اتحفظ كود تحقق جوجل: /google${code}.html` : "اتمسح كود تحقق جوجل.")
    );
  }

  if (path === "/admin/settings/rate" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const n = Number(String(form.get("rate") || "").replace(/,/g, ""));
    if (!Number.isFinite(n) || n <= 0 || n > 1000) {
      return redirect("/admin/settings?err=" + encodeURIComponent("سعر التحويل لازم يكون رقم أكبر من صفر."));
    }
    await run(env, "INSERT INTO settings (key, value) VALUES ('usd_to_egp', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [String(n)]);
    setEgpRate(n);
    return redirect("/admin/settings?ok=" + encodeURIComponent(`اتحفظ سعر التحويل: 1$ = ${n} ج.م`));
  }

  if ((path === "/admin/notifications/preview" || path === "/admin/notifications/send") && method === "POST") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const target = String(form.get("target") || "all").trim();
    const kindRaw = String(form.get("kind") || "free").trim();
    const kind = ["topup", "approval", "free"].includes(kindRaw) ? kindRaw : "free";
    const title = String(form.get("title") || "").trim().slice(0, 120);
    const notifBody = String(form.get("body") || "").trim().slice(0, 600);
    // لينك الأدمن لو موجود، وإلا وجهة النوع الافتراضية (شحن/رفض → الرصيد والشحن).
    const link = safePath(form.get("link")) || NOTIF_TARGETS[kind] || "";
    if (!title) return redirect("/admin/notifications?err=" + encodeURIComponent("العنوان مطلوب."));

    const allUsers = await all(env, "SELECT id, email, name, role, status, balance_micros FROM users ORDER BY created_at ASC");
    let targetEmail = "";
    if (target !== "all") {
      const t = allUsers.find((u) => u.id === target);
      if (!t) return redirect("/admin/notifications?err=" + encodeURIComponent("المستخدم غير موجود."));
      targetEmail = t.email;
    }

    if (path === "/admin/notifications/preview") {
      let notifList = [];
      try {
        notifList = await all(env, "SELECT n.*, u.email FROM notifications n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.created_at DESC LIMIT 30");
      } catch (e) {
        notifList = [];
      }
      return html(
        adminUi.adminPage({
          admin,
          section: "notifications",
          users: allUsers,
          notifList,
          notifPreview: { target, targetEmail, kind, title, body: notifBody, link },
          notifForm: { target, kind, title, body: notifBody, link },
          totals: { users: allUsers.length, requests: 0, spend: 0, balances: allUsers.reduce((a, u) => a + (u.balance_micros || 0), 0) },
        })
      );
    }

    const targets = target === "all" ? allUsers.map((u) => u.id) : [target];
    const createdAt = nowIso();
    try {
      for (const uid of targets) {
        await run(
          env,
          "INSERT INTO notifications (id, user_id, kind, title, body, link, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [newId("ntf_"), uid, kind, title, notifBody, link, createdAt, admin.id]
        );
      }
    } catch (e) {
      return redirect("/admin/notifications?err=" + encodeURIComponent("جدول الإشعارات مش موجود. اضغط «تحديث قاعدة البيانات» من الإعدادات الأول."));
    }
    return redirect("/admin/notifications?ok=" + encodeURIComponent(`اتبعث الإشعار لـ ${targets.length} مستخدم.`));
  }

  if (path === "/admin/schema" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const done = await applySchema(env);
    return redirect("/admin/settings?ok=" + encodeURIComponent(`تم تحديث قاعدة البيانات (${done.length} خطوة).`));
  }

  // تشغيل تنظيف الحسابات غير الموثّقة على الطلب (نفس اللي الكرون اليومي بيعمله).
  if (path === "/admin/maintenance/unverified" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const { remindUnverified, purgeUnverified, UNVERIFIED, exemptCutoff } = await import("../lib/account.js");
    const exemptBefore = await exemptCutoff(env);
    const rem = await remindUnverified(env);
    const deleted = await purgeUnverified(env);
    const out = {
      after_days: UNVERIFIED.deleteAfterDays,
      remind_before_days: UNVERIFIED.remindBeforeDays,
      exempt_before: exemptBefore,
      candidates: rem.candidates,
      reminders_sent: rem.sent,
      reminders_failed: rem.failed,
      deleted,
    };
    if (url.searchParams.get("format") !== "json") {
      return redirect(
        "/admin/settings?ok=" +
          encodeURIComponent(
            `تنظيف الحسابات غير الموثّقة: اتمسح ${deleted} حساب، واتجرّب إرسال ${rem.candidates} تذكير (نجح ${rem.sent}).`
          )
      );
    }
    return new Response(JSON.stringify(out), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }

  if (path === "/admin/families" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const out = await createFamily(env, {
      name: form.get("name"),
      label: String(form.get("label") || "").trim(),
      description: String(form.get("description") || "").trim().slice(0, 200),
    });
    return redirect("/admin/models?" + (out.ok ? "ok=" : "err=") + encodeURIComponent(out.ok ? `تمت إضافة عائلة ${out.name}` : out.error));
  }

  const tAdd = path.match(/^\/admin\/models\/([^/]+)\/targets\/add$/);
  if (tAdd && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const name = dec(tAdd[1]);
    const params = new URLSearchParams(await request.text());
    const ups = params.getAll("upstream");
    const out = await addTargets(env, name, params.get("key_id") || "", ups);
    if (!out.ok) return redirect(`/admin/models?err=${encodeURIComponent(out.error)}`);
    return redirect(`/admin/models?ok=${encodeURIComponent(`اتضاف ${out.added} نموذج${out.skipped ? ` (${out.skipped} كان موجود)` : ""}.`)}`);
  }

  // سعر البيع بس (من غير ما نلمس باقي بيانات الموديل).
  const tPrice = path.match(/^\/admin\/models\/([^/]+)\/price$/);
  if (tPrice && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const name = dec(tPrice[1]);
    const form = await readForm(request);
    const priceOf = (v) => {
      const raw = String(v || "").replace(/,/g, "").trim();
      if (!raw) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };
    const pin = priceOf(form.get("price_in_egp"));
    const pout = priceOf(form.get("price_out_egp"));
    await run(env, "UPDATE models SET price_in_egp = ?, price_out_egp = ?, updated_at = ? WHERE name = ?", [pin, pout, nowIso(), name]);
    const state = pin === null || pout === null ? "السعر اتشال — الموديل رجع من غير سعر" : `سعر البيع: ${pin} / ${pout} ج.م لكل مليون توكن`;
    return redirect("/admin/models?ok=" + encodeURIComponent(`تم حفظ سعر ${name} — ${state}`));
  }

  // «مجاني لحد تاريخ» بس (من غير ما نلمس باقي بيانات الموديل).
  const tFree = path.match(/^\/admin\/models\/([^/]+)\/free$/);
  if (tFree && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const name = dec(tFree[1]);
    const form = await readForm(request);
    const raw = String(form.get("free_until") || "").trim();
    let freeUntil = null;
    if (raw) {
      const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
      if (m) freeUntil = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+02:00`;
      else {
        const t = Date.parse(raw);
        if (Number.isFinite(t)) freeUntil = new Date(t).toISOString();
      }
    }
    await run(env, "UPDATE models SET free_until = ?, updated_at = ? WHERE name = ?", [freeUntil, nowIso(), name]);
    return redirect("/admin/models?ok=" + encodeURIComponent(freeUntil ? `تم حفظ: ${name} مجاني لحد ${freeUntil}` : `تم إلغاء مجانية ${name}`));
  }

  const tCost = path.match(/^\/admin\/models\/([^/]+)\/costs$/);  if (tCost && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const out = await saveCost(env, {
      providerId: form.get("provider_id"),
      upstream: form.get("upstream"),
      inPrice: form.get("in_price"),
      outPrice: form.get("out_price"),
      currency: form.get("currency"),
    });
    return redirect(`/admin/models?${out.ok ? "ok" : "err"}=` + encodeURIComponent(out.ok ? "اتحفظت تكلفة المزوّد." : out.error));
  }

  // سعر بيع نموذج واحد عند المزوّد (الهدف اللي بيرد فعلًا) — الفاتورة بتتحسب بيه.
  const tSell = path.match(/^\/admin\/models\/([^/]+)\/targets\/([^/]+)\/price$/);
  if (tSell && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const out = await saveTargetPrices(env, dec(tSell[1]), dec(tSell[2]), {
      inPrice: form.get("sell_in_egp"),
      outPrice: form.get("sell_out_egp"),
    });
    const msg = out.ok
      ? out.cleared
        ? "اتشال سعر النموذج — رجع لسعر الموديل المنشور."
        : "اتحفظ سعر البيع."
      : out.error;
    return redirect(`/admin/models?${out.ok ? "ok" : "err"}=` + encodeURIComponent(msg));
  }

  const tAct = path.match(/^\/admin\/models\/([^/]+)\/targets\/([^/]+)\/(up|down|toggle|delete)$/);
  if (tAct && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const name = dec(tAct[1]);
    const id = dec(tAct[2]);
    const act = tAct[3];
    if (act === "up" || act === "down") await moveTarget(env, name, id, act);
    else if (act === "toggle") await toggleTarget(env, name, id);
    else await deleteTarget(env, name, id);
    return redirect(`/admin/models?ok=${encodeURIComponent("اتحفظ الترتيب.")}`);
  }

  if (path === "/admin/models/new" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const out = await createModel(env, {
      family: form.get("family"),
      level: form.get("level"),
      label: String(form.get("label") || "").trim(),
      description: String(form.get("description") || "").trim().slice(0, 200),
    });
    return redirect("/admin/models?" + (out.ok ? "ok=" : "err=") + encodeURIComponent(out.ok ? `تمت إضافة الموديل ${out.name}` : out.error));
  }

  if (path === "/admin/providers/check" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const res = await checkAllProviders(env);
    const good = res.filter((r) => r.ok).length;
    const bad = [...new Set(res.filter((r) => !r.ok).map((r) => r.code || "error"))];
    const msg = `فحص ${res.length} مزوّد: ${good} شغال${bad.length ? ` · ${res.length - good} واقع (${bad.join(", ")})` : ""}`;
    return redirect("/admin/providers?" + (bad.length ? "err=" : "ok=") + encodeURIComponent(msg));
  }

  const pCheck = path.match(/^\/admin\/providers\/([^/]+)\/check$/);
  if (pCheck && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const provider = await providerById(env, dec(pCheck[1]));
    if (!provider) return redirect("/admin/providers?err=" + encodeURIComponent("المزوّد غير موجود."));
    const rec = await checkProviderHealth(env, provider);
    const msg = rec.ok
      ? `${provider.name}: شغال · ${rec.models_count} موديل${rec.balance ? ` · رصيد ${rec.balance}` : ""}`
      : `${provider.name}: واقع — ${rec.code}${rec.error ? `: ${rec.error}` : ""}`;
    return redirect("/admin/providers?" + (rec.ok ? "ok=" : "err=") + encodeURIComponent(msg));
  }

  if (path === "/admin/providers" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const out = await addProvider(env, { name: form.get("name"), base_url: form.get("base_url") });
    if (!out.ok) return redirect("/admin/providers?err=" + encodeURIComponent(out.error));
    const plain = String(form.get("key") || "").trim();
    if (plain) {
      const key = await addProviderKey(env, { providerId: out.id, label: form.get("key_label") || "أساسي", plain });
      if (!key.ok) return redirect("/admin/providers?err=" + encodeURIComponent(`تمت إضافة المزوّد، بس المفتاح مش اتحفظ: ${key.error}`));
      return redirect("/admin/providers?ok=" + encodeURIComponent(`تمت إضافة المزوّد ومفتاحه (${key.hint})`));
    }
    return redirect("/admin/providers?ok=" + encodeURIComponent("تمت إضافة المزوّد. ضيف مفتاحه من الكارت اللي ظهر تحت."));
  }

  const providerDiscover = path.match(/^\/admin\/providers\/([^/]+)\/discover$/);
  if (providerDiscover && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const provider = await providerById(env, providerDiscover[1]);
    if (!provider) return redirect("/admin/providers?err=" + encodeURIComponent("المزوّد غير موجود."));
    const out = await discoverProviderModels(env, provider);
    if (!out.ok) return redirect("/admin/providers?err=" + encodeURIComponent(`جلب النماذج فشل: ${out.error}`));
    return redirect("/admin/providers?ok=" + encodeURIComponent(`جبت ${out.models.length} موديل من ${provider.name}.`));
  }

  const providerKeyAdd = path.match(/^\/admin\/providers\/([^/]+)\/keys$/);
  if (providerKeyAdd && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const out = await addProviderKey(env, { providerId: providerKeyAdd[1], label: form.get("label"), plain: form.get("key") });
    return redirect("/admin/providers?" + (out.ok ? "ok=" : "err=") + encodeURIComponent(out.ok ? `تم حفظ المفتاح (${out.hint})` : out.error));
  }

  const providerKeyAction = path.match(/^\/admin\/providers\/([^/]+)\/keys\/([^/]+)\/(activate|disable|delete)$/);
  if (providerKeyAction && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const [, providerId, keyId, action] = providerKeyAction;
    if (action === "delete") await deleteProviderKey(env, providerId, keyId);
    else await setProviderKeyStatus(env, providerId, keyId, action === "activate" ? "active" : "disabled");
    const msg = action === "delete" ? "تم حذف المفتاح" : action === "activate" ? "المفتاح بقى فعّال" : "المفتاح اتوقف";
    return redirect("/admin/providers?ok=" + encodeURIComponent(msg));
  }

  const modelToggle = path.match(/^\/admin\/models\/([^/]+)\/toggle$/);
  if (modelToggle && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const name = dec(modelToggle[1]);
    const model = await getModel(env, name);
    if (!model) return redirect("/admin/models?err=" + encodeURIComponent("الموديل غير موجود"));
    const next = Number(model.enabled) === 1 ? 0 : 1;
    await run(env, `UPDATE models SET enabled = ?, updated_at = ? WHERE name = ?`, [next, nowIso(), name]);
    return redirect("/admin/models?ok=" + encodeURIComponent(next ? `اتفعّل ${name}` : `اتوقف ${name}`));
  }

  const modelEdit = path.match(/^\/admin\/models\/([^/]+)$/);
  if (modelEdit && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const name = dec(modelEdit[1]);
    const model = await getModel(env, name);
    if (!model) return redirect("/admin/models?err=" + encodeURIComponent("الموديل غير موجود"));
    const form = await readForm(request);
    const priceOf = (v) => {
      const raw = String(v || "").replace(/,/g, "").trim();
      if (!raw) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };
    const label = String(form.get("label") || "").trim().slice(0, 40) || model.label;
    const description = String(form.get("description") || "").trim().slice(0, 200);
    const enabled = form.get("enabled") === "1" ? 1 : 0;
    const priceIn = priceOf(form.get("price_in_egp"));
    const priceOut = priceOf(form.get("price_out_egp"));
    const level = String(form.get("level") || "").trim().slice(0, 10);
    // مجاني لحد تاريخ: الخانة بتتبعت من datetime-local زي 2026-12-16T02:00 بتوقيت القاهرة.
    const freeRaw = String(form.get("free_until") || "").trim();
    let freeUntil = null;
    if (freeRaw) {
      const m = freeRaw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
      if (m) freeUntil = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+02:00`;
      else {
        const t = Date.parse(freeRaw);
        if (Number.isFinite(t)) freeUntil = new Date(t).toISOString();
      }
    }
    // المزوّد وموديله عند المزوّد بقوا في «نماذج هذا الموديل»، فمش بنلمسهم من هنا.
    const caps = form.getAll ? form.getAll("caps") : [String(form.get("caps") || "")].filter(Boolean);
    await run(
      env,
      `UPDATE models SET label = ?, description = ?, enabled = ?, price_in_egp = ?, price_out_egp = ?,
              level = ?, capabilities = ?, free_until = ?, updated_at = ? WHERE name = ?`,
      [label, description, enabled, priceIn, priceOut, level, JSON.stringify(caps), freeUntil, nowIso(), name]
    );
    const state = priceIn === null || priceOut === null ? "السعر لسه غير محدد" : `السعر اتحدد: ${priceIn} / ${priceOut} ج.م لكل مليون توكن`;
    return redirect("/admin/models?ok=" + encodeURIComponent(`تم حفظ ${name} — ${state}`));
  }


  // مفتاح «تفعيل الدعوات» في لوحة التحكم: invites=1 يعني التسجيل بكود، وأي حاجة تانية يعني مفتوح.
  if (path === "/admin/signup-mode" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const invitesOn = String(form.get("invites") || "0") === "1";
    await setSignupOpen(env, !invitesOn);
    return redirect(
      "/admin/codes?ok=" +
        encodeURIComponent(invitesOn ? "تم تفعيل الدعوات — التسجيل بقى بكود دعوة" : "تم إيقاف الدعوات — التسجيل مفتوح للكل")
    );
  }

  const adminAction = path.match(/^\/admin\/(users|invites)\/([^/]+)\/(balance|cap|status|revoke|restrict|unrestrict|delete|restore)$/);
  if (adminAction && method === "POST") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const [, kind, targetId, action] = adminAction;
    const form = await readForm(request);
    const now = nowIso();

    if (kind === "users") {
      const target = await one(env, "SELECT * FROM users WHERE id = ?", [targetId]);
      if (!target) return redirect("/admin/users?err=" + encodeURIComponent("المستخدم غير موجود"));
      if (action === "balance") {
        // توكن استخدام-مرة-واحدة: الضغطة التانية أو الريفريش بعد POST مش بيضيفوا تاني.
        if (!(await consumeMoneyToken(env, form.get("once"), "balance"))) {
          return redirect(`/admin/users/${target.id}?err=` + encodeURIComponent("الطلب ده اتنفذ بالفعل. الصفحة اتحدّثت — لو عايز تضيف تاني، اكتب المبلغ واضغط من جديد."));
        }
        const delta = egpToMicros(form.get("amount"));
        if (delta === 0) return redirect(`/admin/users/${target.id}?err=` + encodeURIComponent("المبلغ صفر — مفيش تغيير"));
        // تعديل ذرّي: مفيش قراءة-ثم-كتابة، فمستحيل يضيع تعديل متزامن.
        await run(env, "UPDATE users SET balance_micros = MAX(0, balance_micros + ?), updated_at = ? WHERE id = ?", [delta, now, target.id]);
        const after = await one(env, "SELECT balance_micros FROM users WHERE id = ?", [target.id]);
        const newBalance = Number(after?.balance_micros) || 0;
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "balance", target.id, `${delta > 0 ? "+" : ""}${(delta / 1e6).toFixed(4)} USD → ${(newBalance / 1e6).toFixed(4)}`, now,
        ]);
        return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(`تم تحديث رصيد ${target.email}: ${fmtEgp(newBalance, 2)}`));
      }
      if (action === "cap") {
        const cap = Math.max(0, egpToMicros(form.get("cap")));
        await run(env, "UPDATE users SET daily_cap_micros = ?, updated_at = ? WHERE id = ?", [cap, now, target.id]);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "cap", target.id, cap ? `${(cap / 1e6).toFixed(2)} USD/day` : "no cap", now,
        ]);
        return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(cap ? `الحد اليومي بقى ${fmtEgp(cap, 2)}` : "تم إلغاء الحد اليومي"));
      }
      if (action === "status") {
        if (target.role === "admin") return redirect(`/admin/users/${target.id}?err=` + encodeURIComponent("مينفعش توقف حساب أدمن"));
        const status = form.get("status") === "disabled" ? "disabled" : "active";
        await run(env, "UPDATE users SET status = ?, updated_at = ? WHERE id = ?", [status, now, target.id]);
        // إيقاف الحساب بيقطع جلساته فورًا (الـepoch بيتغير).
        if (status === "disabled") await bumpSessionEpoch(env, target.id);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "status", target.id, status, now,
        ]);
        return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(status === "disabled" ? "تم إيقاف المستخدم" : "تم تشغيل المستخدم"));
      }
      // تقييد: بيوقف الدخول فورًا (الحالة + قطع الجلسات + إيقاف المفاتيح) وبيسجّل السبب.
      if (action === "restrict" || action === "unrestrict") {
        if (target.role === "admin") return redirect(`/admin/users/${target.id}?err=` + encodeURIComponent("مينفعش تقيّد حساب أدمن"));
        if (action === "restrict") {
          const reason = String(form.get("reason") || "").trim().slice(0, 200);
          await run(env, "UPDATE users SET status = 'disabled', restricted_at = ?, restrict_reason = ?, updated_at = ? WHERE id = ?", [now, reason, now, target.id]);
          await bumpSessionEpoch(env, target.id);
          try { await run(env, "UPDATE api_keys SET status = 'disabled' WHERE user_id = ? AND status = 'active'", [target.id]); } catch {}
          await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
            newId("log_"), admin.id, "restrict", target.id, reason || "بدون سبب", now,
          ]);
          return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(`تم تقييد ${target.email} — مش هيقدر يدخل ولا يستخدم مفاتيحه`));
        }
        await run(env, "UPDATE users SET status = 'active', restricted_at = NULL, restrict_reason = NULL, updated_at = ? WHERE id = ?", [now, target.id]);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "unrestrict", target.id, "", now,
        ]);
        return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(`تم فك تقييد ${target.email}`));
      }
      // حذف مؤجل: لازم الأدمن يكتب بريد الحساب بنفسه، والحساب بيقفل فورًا وبيتمسح بعد فترة السماح.
      if (action === "delete") {
        if (target.role === "admin") return redirect(`/admin/users/${target.id}?err=` + encodeURIComponent("مينفعش تحذف حساب أدمن"));
        const typed = String(form.get("confirm") || "").trim().toLowerCase();
        if (!typed || typed !== String(target.email).trim().toLowerCase()) {
          return redirect(`/admin/users/${target.id}?err=` + encodeURIComponent("التأكيد مش مطابق. اكتب بريد الحساب بالظبط عشان الحذف يتم."));
        }
        const days = await accountGraceDays(env);
        const purgeAfter = new Date(Date.now() + days * 86400000).toISOString();
        await run(env, "UPDATE users SET status = 'deleted', deleted_at = ?, purge_after = ?, updated_at = ? WHERE id = ?", [now, purgeAfter, now, target.id]);
        await bumpSessionEpoch(env, target.id);
        try { await run(env, "UPDATE api_keys SET status = 'disabled' WHERE user_id = ? AND status = 'active'", [target.id]); } catch {}
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "soft-delete", target.id,
          `رصيد وقت الحذف ${(Number(target.balance_micros) / 1e6).toFixed(4)} USD · مسح نهائي ${purgeAfter.slice(0, 10)}`, now,
        ]);
        return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(`تم قفل حساب ${target.email}. المسح النهائي بعد ${days} يوم — تقدر ترجّعه قبل كده.`));
      }
      if (action === "restore") {
        await run(env, "UPDATE users SET status = 'active', deleted_at = NULL, purge_after = NULL, updated_at = ? WHERE id = ?", [now, target.id]);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "restore", target.id, "", now,
        ]);
        if (String(form.get("back") || "") === "deleted") {
          return redirect("/admin/users?tab=deleted&ok=" + encodeURIComponent(`تم استرجاع ${target.email} — رجع لقايمة المستخدمين.`));
        }
        return redirect(`/admin/users/${target.id}?ok=` + encodeURIComponent(`تم استرجاع ${target.email}`));
      }
    }

    if (kind === "invites" && action === "revoke") {
      await run(env, "UPDATE invite_codes SET revoked = 1 WHERE code = ?", [targetId]);
      return redirect("/admin/codes?ok=" + encodeURIComponent("تم إلغاء الكود"));
    }
  }

  // صيانة إدارية: حذف حسابات اختبار نهائيًا (أدمن بس، والمسار نفسه مش متعرّف في الواجهة).
  if (path === "/admin/maintenance" && method === "POST") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const op = String(form.get("op") || "");
    // تأكيد مكتوب بإيد الأدمن: العملية دي بتحذف حسابات نهائي، فمش تتشغّل بضغطة واحدة.
    const confirm = String(form.get("confirm") || "").trim().toUpperCase();
    if (!["purge", "clear-locks", "purge-pattern", "delete-topup", "set-password"].includes(op)) {
      return new Response("unknown-op", { status: 400 });
    }
    if (op === "purge-pattern") {
      // حذف بالباترن (LIKE) لحسابات الاختبار المتولّدة تلقائيًا. كل حساب بيتسجل في admin_log.
      const like = String(form.get("like") || "").trim();
      if (like.length < 6) return new Response("like-too-short\n", { status: 400 });
      const rows = await all(env, "SELECT id, email FROM users WHERE email LIKE ? LIMIT 500", [like]);
      const out = [];
      for (const u of rows) {
        for (const sql of [
          "DELETE FROM topup_proofs WHERE topup_id IN (SELECT id FROM topup_requests WHERE user_id = ?)",
          "DELETE FROM topup_requests WHERE user_id = ?",
          "DELETE FROM requests WHERE user_id = ?",
          "DELETE FROM api_keys WHERE user_id = ?",
          "DELETE FROM notifications WHERE user_id = ?",
          "DELETE FROM email_codes WHERE user_id = ?",
          "DELETE FROM invite_codes WHERE user_id = ?",
          "DELETE FROM pending_charges WHERE user_id = ?",
          "DELETE FROM users WHERE id = ?",
        ]) {
          try {
            await run(env, sql, [u.id]);
          } catch {}
        }
        try {
          await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
            newId("log_"), admin.id, "purge-pattern", u.id, u.email, nowIso(),
          ]);
        } catch {}
        out.push("deleted " + u.email);
      }
      return new Response(out.join("\n") + "\n" + "total " + rows.length + "\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    if (op === "set-password") {
      // إعادة تعيين كلمة سر لحساب اختبار (أدمن بس، وكل عملية بتتسجل).
      const email = String(form.get("email") || "").trim().toLowerCase();
      const pw = String(form.get("password") || "");
      if (!email || pw.length < 12) return new Response("weak\n", { status: 400 });
      const target = await one(env, "SELECT id FROM users WHERE email = ?", [email]);
      if (!target) return new Response("not-found\n", { status: 404 });
      const { hashPassword } = await import("../lib/auth.js");
      const hash = await hashPassword(pw);
      await run(env, "UPDATE users SET password_hash = ?, session_epoch = COALESCE(session_epoch, 0) + 1, email_verified_at = COALESCE(email_verified_at, ?), daily_cap_micros = 0, status = 'active', updated_at = ? WHERE id = ?", [
        hash,
        nowIso(),
        nowIso(),
        target.id,
      ]);
      await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
        newId("log_"), admin.id, "set-password", target.id, email, nowIso(),
      ]);
      return new Response("password-reset " + email + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (op === "delete-topup") {
      const id = String(form.get("id") || "").trim();
      if (!id) return new Response("missing-id\n", { status: 400 });
      const del = async (sql) => {
        try {
          return Number((await run(env, sql, [id]))?.meta?.changes ?? 0);
        } catch {
          return -1;
        }
      };
      // اسم العمود topup_id (مش request_id) — بنجرب الاتنين عشان مايفضلش إيصال يتيم.
      let a = await del("DELETE FROM topup_proofs WHERE topup_id = ?");
      if (a < 0) a = await del("DELETE FROM topup_proofs WHERE request_id = ?");
      const b = await del("DELETE FROM topup_requests WHERE id = ?");
      await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
        newId("log_"), admin.id, "delete-topup", id, "proofs=" + a + " rows=" + b, nowIso(),
      ]);
      return new Response("proofs " + a + " rows " + b + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (confirm !== op.toUpperCase().replace("-", "_") && confirm !== op.toUpperCase()) {
      return new Response("تأكيد ناقص: اكتب " + op.toUpperCase().replace("-", "_") + " في خانة التأكيد.\n", {
        status: 400,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    const emails = String(form.get("emails") || "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    if (op === "clear-locks") {
      const out = [];
      for (const email of emails) {
        let removed = 0;
        try {
          // المفاتيح بقت على IP+الحساب، فبنمسح كل مفاتيح الحساب ده من أي IP.
          const r = await run(env, "DELETE FROM login_fails WHERE key LIKE ? OR key = ?", ["%|" + email, "email:" + email]);
          removed = Number(r?.meta?.changes ?? 0);
        } catch {
          removed = -1;
        }
        out.push(email + " lock: " + removed);
        try {
          await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
            newId("log_"), admin.id, "clear-locks", email, "removed=" + removed, nowIso(),
          ]);
        } catch {}
      }
      return new Response(out.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    const lines = [];
    for (const email of emails) {
      const u = await one(env, "SELECT id, email FROM users WHERE email = ?", [email]);
      if (!u) {
        lines.push(email + ": not-found");
        continue;
      }
      const del = async (sql, label) => {
        try {
          const r = await run(env, sql, [u.id]);
          lines.push(email + " " + label + ": " + Number(r?.meta?.changes ?? 0));
        } catch (e) {
          lines.push(email + " " + label + ": skip");
        }
      };
      await del("DELETE FROM topup_proofs WHERE request_id IN (SELECT id FROM topup_requests WHERE user_id = ?)", "proofs");
      await del("DELETE FROM topup_requests WHERE user_id = ?", "topup_requests");
      await del("DELETE FROM requests WHERE user_id = ?", "requests");
      await del("DELETE FROM api_keys WHERE user_id = ?", "api_keys");
      await del("DELETE FROM notifications WHERE user_id = ?", "notifications");
      await del("DELETE FROM email_codes WHERE user_id = ?", "email_codes");
      await del("DELETE FROM invite_codes WHERE user_id = ?", "invite_codes");
      await del("DELETE FROM users WHERE id = ?", "users");
      try {
        await run(env, "DELETE FROM login_fails WHERE key = ?", ["email:" + email]);
      } catch {}
      await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
        newId("log_"),
        admin.id,
        "purge-qa",
        u.id,
        email,
        nowIso(),
      ]);
    }
    return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  const adminProof = path.match(/^\/admin\/topups\/([^/]+)\/proof$/);
  if (adminProof && method === "GET") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const proof = await proofFor(env, dec(adminProof[1]));
    if (!proof) return new Response("لا يوجد إيصال", { status: 404 });
    const bin = atob(proof.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, {
      headers: { "content-type": proof.mime || "image/jpeg", "cache-control": "no-store", "x-content-type-options": "nosniff" },
    });
  }

  if (path === "/admin/settings/identity" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const current = await getIdentity(env);
    const on = String(form.get("on") || "") === "1";
    const template = String(form.get("template") ?? current.template);
    await saveIdentity(env, { on, template });
    return redirect("/admin/settings?ok=" + encodeURIComponent(on ? "هوية الموديل متفعلة" : "هوية الموديل مقفولة"));
  }

  if (path === "/admin/settings/pay" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const data = {};
    for (const key of ["pay_wallet_number", "pay_wallet_name", "pay_instapay", "pay_bank_name", "pay_bank_account", "pay_bank_holder", "pay_notes"]) {
      if (form.has(key)) data[key] = form.get(key);
    }
    await savePayInfo(env, data);
    return redirect("/admin/settings?ok=" + encodeURIComponent("اتحفظت بيانات التحويل."));
  }

  const topupAction = path.match(/^\/admin\/topups\/([^/]+)\/(approve|reject)$/);
  if (topupAction && method === "POST") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const [, topupId, action] = topupAction;
    const approve = action === "approve";
    const form = await readForm(request);
    const reason = String(form.get("reason") || "").trim().slice(0, 300);
    if (!approve && !reason) return redirect("/admin/topups?err=" + encodeURIComponent("سبب الرفض مطلوب — اكتبه الأول."));
    const result = await decideRequest(env, admin, topupId, approve, reason);
    if (!result.ok) return redirect("/admin/topups?err=" + encodeURIComponent(result.error));
    return redirect(
      "/admin/topups?ok=" +
        encodeURIComponent(
          approve
            ? `تمت الموافقة على ${result.request.amount_egp} ج.م — الرصيد اتضاف.`
            : `تم رفض طلب ${result.request.amount_egp} ج.م، والسبب اتبعت للمستخدم في إشعار.`
        )
    );
  }

  if (path === "/admin/invites" && method === "POST") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const note = String(form.get("note") || "").trim();
    const maxUses = Math.max(1, Math.min(1000, Number(form.get("max_uses") || 1) || 1));
    const code = randomCode(8);
    await run(env, "INSERT INTO invite_codes (code, note, max_uses, used_count, revoked, created_by, created_at) VALUES (?, ?, ?, 0, 0, ?, ?)", [
      code, note, maxUses, admin.id, nowIso(),
    ]);
    return redirect(`/admin/codes?invite=${encodeURIComponent(code)}&ok=${encodeURIComponent("تم توليد كود الدعوة")}`);
  }

  // أي مسار مش معروف: نفس الـ404 الثابتة بالظبط، من غير صدى للمسار المطلوب.
  return notFoundPage();
}
