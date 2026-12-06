// كل حاجة الدخول والتسجيل هنا. عشان استبدال النظام (مثلاً Supabase) يبقى في مكان واحد.
import { one, run, newId, nowIso } from "../lib/db.js";
import { hashPassword, verifyPassword, signSession, verifySession } from "../lib/auth.js";
import { html, redirect, parseCookies, setCookie, clearCookie, readForm } from "../lib/http.js";
import { signupOpen, consumeInvite, ensureUserInvite } from "../lib/invites.js";
import { authPage, forgotPage } from "./pages.js";
import { handleGoogle } from "./google.js";

const COOKIE = "suly_session";

export function secret(env) {
  return env.SESSION_SECRET || "dev-only-insecure-secret";
}

export async function currentUser(env, request) {
  const cookies = parseCookies(request);
  const uid = await verifySession(secret(env), cookies[COOKIE]);
  if (!uid) return null;
  return await one(env, "SELECT * FROM users WHERE id = ?", [uid]);
}

export async function requireUser(env, request) {
  const user = await currentUser(env, request);
  if (!user) return { user: null, response: redirect("/login?err=" + encodeURIComponent("لازم تسجل دخول الأول")) };
  return { user, response: null };
}

export async function sessionCookie(env, userId) {
  return setCookie(COOKIE, await signSession(secret(env), userId));
}

export function homeFor() {
  return "/dashboard";
}

export async function handleAuth(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const googleReady = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  if (path === "/auth/google/start" || path === "/auth/google/callback") {
    return await handleGoogle(request, env, url);
  }

  if (path === "/forgot") {
    return html(forgotPage());
  }

  if (path === "/login") {
    if (method === "GET") {
      const user = await currentUser(env, request);
      if (user) return redirect(homeFor(user));
      const mode = url.searchParams.get("mode") === "signup" ? "signup" : "login";
      return html(
        authPage({
          mode,
          google: googleReady,
          open: await signupOpen(env),
          code: (url.searchParams.get("code") || "").trim().toUpperCase(),
        })
      );
    }
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return html(authPage({ mode: "login", google: googleReady, error: "البريد أو كلمة المرور غلط.", values: { email } }), 401);
    }
    if (user.status !== "active") {
      return html(authPage({ mode: "login", google: googleReady, error: "الحساب موقوف. كلم الإدارة.", values: { email } }), 403);
    }
    const cookie = setCookie(COOKIE, await signSession(secret(env), user.id));
    return redirect(homeFor(user), { "set-cookie": cookie });
  }

  if (path === "/signup") {
    const openSignup = await signupOpen(env);
    const code = (url.searchParams.get("code") || "").trim().toUpperCase();
    if (method === "GET") {
      return redirect("/login?mode=signup" + (code ? "&code=" + encodeURIComponent(code) : ""));
    }
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const name = String(form.get("name") || "").trim();
    const invite = String(form.get("invite") || "").trim().toUpperCase() || code;
    const values = { email, name };
    const fail = (msg) =>
      html(authPage({ mode: "signup", google: googleReady, open: openSignup, code: invite, error: msg, values }), 400);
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

  if (path === "/logout") {
    return redirect("/", { "set-cookie": clearCookie(COOKIE) });
  }

  return null;
}
