import { all, one, run, newId, nowIso } from "../lib/db.js";
import {
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  generateApiKey,
  sha256Hex,
  randomCode,
} from "../lib/auth.js";
import { html, redirect, parseCookies, setCookie, clearCookie, readForm, escapeHtml } from "../lib/http.js";
import { cairoDay, dollarsToMicros, fmtUsd } from "../lib/money.js";
import { models, APP_NAME } from "../config.js";
import * as pages from "../ui/pages.js";
import { signupOpen, setSignupOpen, ensureUserInvite, consumeInvite } from "../lib/invites.js";

const COOKIE = "suly_session";

function secret(env) {
  return env.SESSION_SECRET || "dev-only-insecure-secret";
}

export async function currentUser(env, request) {
  const cookies = parseCookies(request);
  const uid = await verifySession(secret(env), cookies[COOKIE]);
  if (!uid) return null;
  return await one(env, "SELECT * FROM users WHERE id = ?", [uid]);
}

async function requireUser(env, request) {
  const user = await currentUser(env, request);
  if (!user) return { user: null, response: redirect("/login?err=" + encodeURIComponent("لازم تسجل دخول الأول")) };
  return { user, response: null };
}

async function requireAdmin(env, request) {
  const { user, response } = await requireUser(env, request);
  if (response) return { user: null, response };
  if (user.role !== "admin") {
    return { user: null, response: html(pages.errorPage({ title: "مش مسموح", message: "الصفحة دي للإدارة بس.", user }), 403) };
  }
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

async function recentRequests(env, userId, limit = 20) {
  return await all(
    env,
    `SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    [userId, limit]
  );
}

function baseUrl(url) {
  return `${url.protocol}//${url.host}`;
}

async function renderDashboard(env, request, url, { newKey = null, flash = "" } = {}) {
  const { user } = await requireUser(env, request);
  const day = cairoDay();
  const { totals, todaySpend } = await userStats(env, user.id, day);
  const recent = await recentRequests(env, user.id, 20);
  const invite = await ensureUserInvite(env, user);
  const keys = await all(
    env,
    "SELECT * FROM api_keys WHERE user_id = ? ORDER BY (status = 'active') DESC, created_at DESC",
    [user.id]
  );
  return html(
    pages.dashboardPage({
      user,
      keys,
      todaySpend,
      totals,
      recent,
      models: models(env),
      baseUrl: baseUrl(url),
      invite,
      inviteLink: invite ? `${baseUrl(url)}/signup?code=${invite.code}` : "",
      newKey,
      flash,
    })
  );
}

export async function handleWeb(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const day = cairoDay();

  // ---------- الصفحة الرئيسية ----------
  if (path === "/" && method === "GET") {
    const user = await currentUser(env, request);
    return html(pages.landing({ models: models(env) }));
  }

  // ---------- الإعداد الأول ----------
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
    if (password.length < 10) return html(pages.setupPage({ error: "كلمة المرور لازم ١٠ أحرف على الأقل لحساب الإدارة." }), 400);
    const id = newId("usr_");
    const now = nowIso();
    await run(
      env,
      `INSERT INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', 'active', 0, 0, ?, ?)`,
      [id, email, name, await hashPassword(password), now, now]
    );
    const cookie = setCookie(COOKIE, await signSession(secret(env), id));
    return redirect("/admin?ok=" + encodeURIComponent("تم إنشاء حساب الإدارة. اعمل كود دعوة عشان تسجّل مستخدمين."), { "set-cookie": cookie });
  }

  // ---------- التسجيل ----------
  if (path === "/signup") {
    const openSignup = await signupOpen(env);
    const googleReady = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    if (method === "GET") {
      return html(pages.signupPage({ values: { invite: (url.searchParams.get("code") || "").trim().toUpperCase() }, google: googleReady, open: openSignup }));
    }
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const name = String(form.get("name") || "").trim();
    const invite = String(form.get("invite") || "").trim().toUpperCase();
    const values = { email, name, invite };
    const fail = (msg) => html(pages.signupPage({ error: msg, values, google: googleReady, open: openSignup }), 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("بريد إلكتروني غير صالح.");
    if (password.length < 8) return fail("كلمة المرور لازم ٨ أحرف على الأقل.");
    const exists = await one(env, "SELECT id FROM users WHERE email = ?", [email]);
    if (exists) return fail("البريد ده مسجّل بالفعل.");
    if (!openSignup) {
      const check = await consumeInvite(env, invite);
      if (!check.ok) return fail(check.error);
    }
    const id = newId("usr_");
    const now = nowIso();
    await run(
      env,
      `INSERT INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, invite_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'user', 'active', 0, 0, ?, ?, ?)`,
      [id, email, name, await hashPassword(password), openSignup ? null : invite, now, now]
    );
    const created = await one(env, "SELECT * FROM users WHERE id = ?", [id]);
    await ensureUserInvite(env, created);
    const cookie = setCookie(COOKIE, await signSession(secret(env), id));
    return redirect("/dashboard?ok=" + encodeURIComponent("تم إنشاء حسابك. اعمل مفتاح الـ API عشان تبدأ."), { "set-cookie": cookie });
  }

  // ---------- الدخول ----------
  if (path === "/login") {
    if (method === "GET") return html(pages.loginPage({ google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) }));
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return html(pages.loginPage({ error: "البريد أو كلمة المرور غلط.", email }), 401);
    }
    if (user.status !== "active") return html(pages.loginPage({ error: "الحساب موقوف. كلم الإدارة.", email }), 403);
    const cookie = setCookie(COOKIE, await signSession(secret(env), user.id));
    return redirect(user.role === "admin" ? "/admin" : "/dashboard", { "set-cookie": cookie });
  }

  if (path === "/logout") {
    return redirect("/", { "set-cookie": clearCookie(COOKIE) });
  }

  // ---------- لوحة المستخدم ----------
  if (path === "/dashboard") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    if (user.status !== "active") return html(pages.errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الإدارة.", user }), 403);
    const flash = url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : "";
    return await renderDashboard(env, request, url, { flash });
  }

  // إنشاء مفتاح جديد (بيتضاف جنب المفاتيح التانية، مش بيوقفها)
  if ((path === "/dashboard/key" || path === "/dashboard/keys") && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const label = String(form.get("label") || "").trim().slice(0, 40);
    const { plain, prefix } = generateApiKey();
    const hash = await sha256Hex(plain);
    await run(
      env,
      `INSERT INTO api_keys (id, user_id, key_hash, key_prefix, label, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [newId("key_"), user.id, hash, prefix, label || "مفتاح", nowIso()]
    );
    return await renderDashboard(env, request, url, { newKey: plain });
  }

  // إيقاف مفتاح واحد بس (الباقي بيفضل شغال)
  if (path === "/dashboard/keys/revoke" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) {
      return await renderDashboard(env, request, url, { flash: `<div class="flash bad">المفتاح مش موجود على حسابك.</div>` });
    }
    await run(env, "UPDATE api_keys SET status = 'disabled' WHERE id = ? AND user_id = ?", [id, user.id]);
    return redirect("/dashboard?ok=" + encodeURIComponent(`المفتاح "${target.label || target.key_prefix}" اتوقف.`));
  }

  if (path === "/usage") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const { totals, todaySpend } = await userStats(env, user.id, day);
    const recent = await recentRequests(env, user.id, 20);
    const byModel = await all(
      env,
      `SELECT model, COUNT(*) AS count, SUM(prompt_tokens + completion_tokens) AS tokens, SUM(cost_micros) AS spend
         FROM requests WHERE user_id = ? GROUP BY model ORDER BY spend DESC`,
      [user.id]
    );
    return html(pages.usagePage({ user, totals, todaySpend, recent, byModel }));
  }

  // ---------- التوثيق ----------
  if (path === "/docs") {
    const user = await currentUser(env, request);
    return html(pages.docsPage({ user, models: models(env), baseUrl: baseUrl(url) }));
  }

  // ---------- الأدمن ----------
  if (path === "/admin" && method === "GET") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const users = await all(
      env,
      `SELECT u.*,
              (SELECT COUNT(*) FROM requests r WHERE r.user_id = u.id) AS request_count,
              (SELECT COALESCE(SUM(cost_micros), 0) FROM requests r WHERE r.user_id = u.id) AS total_spend,
              (SELECT COALESCE(SUM(cost_micros), 0) FROM requests r WHERE r.user_id = u.id AND r.day = ?) AS today_spend
         FROM users u ORDER BY u.created_at ASC`,
      [day]
    );
    const invites = await all(env, "SELECT * FROM invite_codes ORDER BY created_at DESC LIMIT 30");
    const totals = {
      users: users.length,
      requests: users.reduce((a, u) => a + (u.request_count || 0), 0),
      spend: users.reduce((a, u) => a + (u.total_spend || 0), 0),
      balances: users.reduce((a, u) => a + (u.balance_micros || 0), 0),
    };
    const flash = url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : "";
    const newInvite = url.searchParams.get("invite") || null;
    const openSignup = await signupOpen(env);
    return html(pages.adminPage({ admin, users, invites, totals, flash, newInvite, open: openSignup }));
  }

  if (path === "/admin/signup-mode" && method === "POST") {
    const { response } = await requireAdmin(env, request);
    if (response) return response;
    const form = await readForm(request);
    const open = String(form.get("open") || "") === "1";
    await setSignupOpen(env, open);
    return redirect("/admin?ok=" + encodeURIComponent(open ? "التسجيل مفتوح للكل دلوقتي" : "التسجيل رجع بكود دعوة بس"));
  }

  const adminAction = path.match(/^\/admin\/(users|invites)\/([^/]+)\/(balance|cap|status|revoke)$/);
  if (adminAction && method === "POST") {
    const { user: admin, response } = await requireAdmin(env, request);
    if (response) return response;
    const [, kind, targetId, action] = adminAction;
    const form = await readForm(request);
    const now = nowIso();

    if (kind === "users") {
      const target = await one(env, "SELECT * FROM users WHERE id = ?", [targetId]);
      if (!target) return redirect("/admin?ok=" + encodeURIComponent("المستخدم غير موجود"));
      if (action === "balance") {
        const delta = dollarsToMicros(form.get("amount"));
        if (delta === 0) return redirect("/admin?ok=" + encodeURIComponent("المبلغ صفر — مفيش تغيير"));
        const newBalance = Math.max(0, (target.balance_micros || 0) + delta);
        await run(env, "UPDATE users SET balance_micros = ?, updated_at = ? WHERE id = ?", [newBalance, now, target.id]);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "balance", target.id, `${delta > 0 ? "+" : ""}${(delta / 1e6).toFixed(4)} USD → ${(newBalance / 1e6).toFixed(4)}`, now,
        ]);
        return redirect("/admin?ok=" + encodeURIComponent(`تم تحديث رصيد ${target.email}: $${fmtUsd(newBalance, 4)}`));
      }
      if (action === "cap") {
        const cap = Math.max(0, dollarsToMicros(form.get("cap")));
        await run(env, "UPDATE users SET daily_cap_micros = ?, updated_at = ? WHERE id = ?", [cap, now, target.id]);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "cap", target.id, cap ? `${(cap / 1e6).toFixed(2)} USD/day` : "no cap", now,
        ]);
        return redirect("/admin?ok=" + encodeURIComponent(cap ? `الحد اليومي بقى $${fmtUsd(cap, 2)}` : "تم إلغاء الحد اليومي"));
      }
      if (action === "status") {
        if (target.role === "admin") return redirect("/admin?ok=" + encodeURIComponent("مينفعش توقف حساب أدمن"));
        const status = form.get("status") === "disabled" ? "disabled" : "active";
        await run(env, "UPDATE users SET status = ?, updated_at = ? WHERE id = ?", [status, now, target.id]);
        await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
          newId("log_"), admin.id, "status", target.id, status, now,
        ]);
        return redirect("/admin?ok=" + encodeURIComponent(status === "disabled" ? "تم إيقاف المستخدم" : "تم تشغيل المستخدم"));
      }
    }

    if (kind === "invites" && action === "revoke") {
      await run(env, "UPDATE invite_codes SET revoked = 1 WHERE code = ?", [targetId]);
      return redirect("/admin?ok=" + encodeURIComponent("تم إلغاء الكود"));
    }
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
    return redirect(`/admin?invite=${encodeURIComponent(code)}&ok=${encodeURIComponent("تم توليد كود الدعوة")}`);
  }

  return html(pages.errorPage({ title: "الصفحة مش موجودة", message: `المسار ${path} مش موجود.` }), 404);
}
