import { all, one, run, newId, nowIso } from "../lib/db.js";
import { hashPassword, generateApiKey, sha256Hex, randomCode } from "../lib/auth.js";
import { html, redirect, readForm, escapeHtml, json } from "../lib/http.js";
import { currentUser, requireUser, handleAuth, sessionCookie } from "../auth/index.js";
import { cairoDay, dollarsToMicros, fmtUsd, fmtEgp, egpRate } from "../lib/money.js";
import { models, APP_NAME, priced, findModel } from "../config.js";
import * as pages from "../ui/pages.js";
import { playgroundPage } from "../ui/playground.js";
import { runChatCompletion } from "./api.js";
import { signupOpen, setSignupOpen, ensureUserInvite } from "../lib/invites.js";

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

async function renderKeys(env, request, url, { newKey = null, flash = "" } = {}) {
  const { user } = await requireUser(env, request);
  const keys = await all(
    env,
    "SELECT * FROM api_keys WHERE user_id = ? ORDER BY (status = 'active') DESC, created_at DESC",
    [user.id]
  );
  return html(pages.keysPage({ user, keys, newKey, flash }));
}

export async function handleWeb(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const day = cairoDay();

  // ---------- الدخول والتسجيل (موديول الـ auth) ----------
  const authResponse = await handleAuth(request, env, url);
  if (authResponse) return authResponse;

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
    const cookie = await sessionCookie(env, id);
    return redirect("/admin?ok=" + encodeURIComponent("تم إنشاء حساب الإدارة. اعمل كود دعوة عشان تسجّل مستخدمين."), { "set-cookie": cookie });
  }

  // ---------- المفاتيح ----------
  if (path === "/keys" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const flash = url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : "";
    return await renderKeys(env, request, url, { flash });
  }

  if ((path === "/keys/create" || path === "/dashboard/keys" || path === "/dashboard/key") && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const label = String(form.get("label") || "").trim().slice(0, 40);
    const { plain, prefix } = generateApiKey();
    await run(
      env,
      `INSERT INTO api_keys (id, user_id, key_hash, key_prefix, label, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [newId("key_"), user.id, await sha256Hex(plain), prefix, label || "مفتاح", nowIso()]
    );
    return await renderKeys(env, request, url, { newKey: plain });
  }

  if ((path === "/keys/revoke" || path === "/dashboard/keys/revoke") && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const form = await readForm(request);
    const id = String(form.get("id") || "");
    const target = await one(env, "SELECT * FROM api_keys WHERE id = ? AND user_id = ?", [id, user.id]);
    if (!target) return redirect("/keys?ok=" + encodeURIComponent("المفتاح مش موجود على حسابك."));
    await run(env, "UPDATE api_keys SET status = 'disabled' WHERE id = ? AND user_id = ?", [id, user.id]);
    return redirect("/keys?ok=" + encodeURIComponent(`المفتاح "${target.label || target.key_prefix}" اتوقف.`));
  }

  // ---------- الحساب ----------
  if (path === "/account" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    const invite = await ensureUserInvite(env, user);
    return html(
      pages.accountPage({
        user,
        invite,
        inviteLink: invite ? `${baseUrl(url)}/signup?code=${invite.code}` : "",
        flash: url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : "",
      })
    );
  }

  // ---------- لوحة المستخدم ----------
  if (path === "/dashboard") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    if (user.status !== "active") return html(pages.errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الإدارة.", user }), 403);
    const flash = url.searchParams.get("ok") ? `<div class="flash ok">${escapeHtml(url.searchParams.get("ok"))}</div>` : "";
    return await renderDashboard(env, request, url, { flash });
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

  // ---------- تجربة النماذج ----------
  if (path === "/playground" && method === "GET") {
    const { user, response } = await requireUser(env, request);
    if (response) return response;
    if (user.status !== "active") return html(pages.errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الإدارة.", user }), 403);
    const rate = egpRate(env);
    const { todaySpend } = await userStats(env, user.id, day);
    const activeKey = await one(
      env,
      "SELECT id FROM api_keys WHERE user_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1",
      [user.id]
    );
    const list = models(env).map((m) => ({
      ...m,
      priced: priced(m),
      priceInEgp: priced(m) ? fmtEgp(m.price_in, rate) : "",
      priceOutEgp: priced(m) ? fmtEgp(m.price_out, rate) : "",
    }));
    return html(
      playgroundPage({
        user,
        models: list,
        rate,
        hasKey: Boolean(activeKey),
        todaySpend,
        balanceEgp: fmtEgp(user.balance_micros, rate),
      })
    );
  }

  if (path === "/playground/chat" && method === "POST") {
    const { user, response } = await requireUser(env, request);
    if (response) return json({ error: { message: "لازم تسجل دخول الأول.", type: "authentication_error", code: "not_logged_in", param: null } }, 401);
    if (user.status !== "active") return json({ error: { message: "الحساب موقوف. كلم الإدارة.", type: "permission_error", code: "account_disabled", param: null } }, 403);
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
      const hasPrice = priced(findModel(env, body?.model));
      payload.playground = {
        unpriced: !hasPrice,
        cost_egp: hasPrice ? fmtEgp(result.meta.cost, rate) : "",
        balance_egp: fmtEgp(result.meta.balance, rate),
      };
    }
    return json(payload, result.status);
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
