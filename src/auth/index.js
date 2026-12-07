// كل حاجة الدخول والتسجيل هنا. عشان استبدال النظام (مثلاً Supabase) يبقى في مكان واحد.
import { one, run, newId, nowIso } from "../lib/db.js";
import { hashPassword, verifyPassword, signSession, verifySession } from "../lib/auth.js";
import { html, redirect, parseCookies, setCookie, clearCookie, readForm } from "../lib/http.js";
import { errorPage } from "../ui/pages.js";
import { signupOpen, consumeInvite, ensureUserInvite } from "../lib/invites.js";
import { authPage, forgotPage, codePage } from "./pages.js";
import { handleGoogle } from "./google.js";
import { issueCode, verifyCode, cooldownLeft, MAX_ATTEMPTS } from "../lib/emailcodes.js";
import { sendMail, mailerStatus } from "../lib/mailer.js";
import { verifyEmail, resetEmail } from "../ui/emails.js";

const COOKIE = "suly_session";

export function secret(env) {
  const v = env && env.SESSION_SECRET;
  if (!v) throw new Error("SESSION_SECRET مش متظبط على السيرفر — الخدمة بتقف بدل ما تشتغل بسر ضعيف.");
  return v;
}

// حماية كلمة السر من التخمين: عدّاد فشل لكل بريد ولكل IP مع تأخير مضاعف.
const LOGIN_MAX_FAILS = 5;
const LOGIN_BASE_BACKOFF_MS = 15 * 60 * 1000;

async function loginLockedUntil(env, keys) {
  let until = 0;
  for (const k of keys) {
    let row = null;
    try {
      row = await one(env, "SELECT count, last_at FROM login_fails WHERE key = ?", [k]);
    } catch {
      continue;
    }
    if (!row) continue;
    const n = Number(row.count) || 0;
    if (n < LOGIN_MAX_FAILS) continue;
    const last = Date.parse(row.last_at || "") || 0;
    const backoff = Math.min(LOGIN_BASE_BACKOFF_MS * Math.pow(2, Math.min(5, n - LOGIN_MAX_FAILS)), 24 * 3600 * 1000);
    until = Math.max(until, last + backoff);
  }
  return until;
}

async function loginFailed(env, keys) {
  const now = nowIso();
  for (const k of keys) {
    try {
      await run(
        env,
        `INSERT INTO login_fails (key, count, first_at, last_at) VALUES (?, 1, ?, ?)
         ON CONFLICT(key) DO UPDATE SET count = count + 1, last_at = excluded.last_at`,
        [k, now, now]
      );
    } catch {}
  }
}

async function loginCleared(env, keys) {
  for (const k of keys) {
    try {
      await run(env, "DELETE FROM login_fails WHERE key = ?", [k]);
    } catch {}
  }
}

export async function bumpSessionEpoch(env, userId) {
  await run(env, "UPDATE users SET session_epoch = COALESCE(session_epoch, 0) + 1, updated_at = ? WHERE id = ?", [nowIso(), userId]);
}

export function isVerified(user) {
  return Boolean(user && user.email_verified_at);
}

function clientIp(request) {
  return String(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
}

export async function currentUser(env, request) {
  const cookies = parseCookies(request);
  const sess = await verifySession(secret(env), cookies[COOKIE]);
  if (!sess || !sess.uid) return null;
  const uid = sess.uid;
  try {
    // عدد الإشعارات غير المقروءة بيتحسب هنا مرة واحدة، عشان الجرس يظهر في كل صفحة.
    const row = await one(
      env,
      `SELECT u.*, (SELECT COUNT(*) FROM notifications n WHERE n.user_id = u.id AND n.read_at IS NULL) AS unread_count
         FROM users u WHERE u.id = ?`,
      [uid]
    );
    if (!row) return null;
    if ((Number(row.session_epoch) || 0) !== sess.epoch) return null;
    return row;
  } catch (e) {
    const row = await one(env, "SELECT * FROM users WHERE id = ?", [uid]);
    if (!row) return null;
    if ((Number(row.session_epoch) || 0) !== sess.epoch) return null;
    return row;
  }
}

export async function requireUser(env, request) {
  const user = await currentUser(env, request);
  if (!user) return { user: null, response: redirect("/login?err=" + encodeURIComponent("لازم تسجل دخول الأول")) };
  if (user.status !== "active") {
    return {
      user: null,
      response: html(
        errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الإدارة.", user }),
        403,
        { "set-cookie": clearCookie(COOKIE) }
      ),
    };
  }
  return { user, response: null };
}

export async function sessionCookie(env, userId, epoch = 0) {
  return setCookie(COOKIE, await signSession(secret(env), userId, epoch));
}

export function homeFor() {
  return "/dashboard";
}

/** يصدر كود وبيبعته. بيرجع { ok, error, wait } */
async function sendCode(env, { user, purpose, request }) {
  const ip = clientIp(request);
  const issued = await issueCode(env, { user, purpose, ip });
  if (!issued.ok) return issued;
  const mail = purpose === "reset" ? resetEmail({ code: issued.code, email: user.email }) : verifyEmail({ code: issued.code, email: user.email });
  const sent = await sendMail(env, { to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
  if (!sent.ok) console.log("code-mail-not-sent", purpose, user.email, sent.error || sent.mode);
  return { ok: true, delivered: sent.ok };
}

function codeMessage(code) {
  switch (code) {
    case "expired":
      return "الكود انتهى وقته. اطلب كود جديد.";
    case "bad_code":
      return "الكود غلط. راجع الأرقام وجرب تاني.";
    case "too_many_attempts":
      return "محاولات كتير على الكود ده. اطلب كود جديد.";
    case "no_code":
      return "مفيش كود شغال. اطلب كود جديد.";
    case "cooldown":
      return "استنى شوية قبل ما تطلب كود جديد.";
    case "too_many":
      return "طلبات كتير على نفس البريد. جرّب بعد ربع ساعة.";
    default:
      return "حصلت مشكلة. جرّب تاني.";
  }
}

export async function handleAuth(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const googleReady = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const mailerDown = !mailerStatus(env).ready;

  if (path === "/auth/google/start" || path === "/auth/google/callback") {
    return await handleGoogle(request, env, url);
  }

  // ---------- تأكيد البريد ----------
  if (path === "/verify") {
    const user = await currentUser(env, request);
    if (!user) return redirect("/login?err=" + encodeURIComponent("لازم تسجل دخول الأول"));
    if (isVerified(user)) return redirect("/dashboard");
    if (method === "GET") {
      const err = url.searchParams.get("err") || "";
      return html(
        codePage({
          mode: "verify",
          email: user.email,
          error: err,
          sent: url.searchParams.get("sent") === "1",
          cooldown: await cooldownLeft(env, user.id, "verify"),
          mailerDown,
        })
      );
    }
    const form = await readForm(request);
    const res = await verifyCode(env, { user, purpose: "verify", code: String(form.get("code") || "") });
    if (!res.ok) {
      return html(
        codePage({
          mode: "verify",
          email: user.email,
          error: codeMessage(res.error),
          attemptsLeft: res.attemptsLeft ?? null,
          cooldown: await cooldownLeft(env, user.id, "verify"),
          mailerDown,
        }),
        400
      );
    }
    await run(env, "UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?", [nowIso(), nowIso(), user.id]);
    return redirect("/dashboard?ok=" + encodeURIComponent("تم تأكيد بريدك. حسابك اتفعّل."));
  }

  if (path === "/verify/resend" && method === "POST") {
    const user = await currentUser(env, request);
    if (!user) return redirect("/login");
    if (isVerified(user)) return redirect("/dashboard");
    const sent = await sendCode(env, { user, purpose: "verify", request });
    if (!sent.ok) {
      return redirect("/verify?err=" + encodeURIComponent(sent.error === "cooldown" ? `استنى ${sent.wait || 60} ثانية قبل ما تطلب كود جديد.` : codeMessage(sent.error)));
    }
    if (!sent.delivered && !mailerDown) {
      return redirect("/verify?sent=1&err=" + encodeURIComponent("الكود اتجدد بس مش اتبعت — خدمة البريد فيها مشكلة. جرّب تاني أو كلّم الدعم."));
    }
    return redirect("/verify?sent=1");
  }

  // ---------- استعادة كلمة السر ----------
  if (path === "/forgot") {
    if (method === "GET") {
      return html(forgotPage({ sent: url.searchParams.get("sent") === "1", error: url.searchParams.get("err") || "", mailerDown }));
    }
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    // نفس الرد سواء البريد موجود أو لأ — عشان محدش يعرف مين مسجل.
    if (user) await sendCode(env, { user, purpose: "reset", request });
    return redirect("/reset?email=" + encodeURIComponent(email) + "&sent=1");
  }

  if (path === "/reset") {
    const email = String((method === "GET" ? url.searchParams.get("email") : "") || "").trim().toLowerCase();
    if (method === "GET") {
      if (!email) return redirect("/forgot");
      const user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
      return html(
        codePage({
          mode: "reset",
          email,
          error: url.searchParams.get("err") || "",
          sent: url.searchParams.get("sent") === "1",
          cooldown: user ? await cooldownLeft(env, user.id, "reset") : 0,
          mailerDown,
        })
      );
    }
    const form = await readForm(request);
    const formEmail = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const user = await one(env, "SELECT * FROM users WHERE email = ?", [formEmail]);
    if (!user) {
      return html(codePage({ mode: "reset", email: formEmail, error: "الكود غلط أو انتهى. اطلب كود جديد من صفحة الاستعادة.", mailerDown }), 400);
    }
    if (password.length < 8) {
      return html(
        codePage({ mode: "reset", email: formEmail, error: "كلمة السر لازم ٨ أحرف على الأقل.", cooldown: await cooldownLeft(env, user.id, "reset"), mailerDown }),
        400
      );
    }
    const res = await verifyCode(env, { user, purpose: "reset", code: String(form.get("code") || "") });
    if (!res.ok) {
      return html(
        codePage({
          mode: "reset",
          email: formEmail,
          error: codeMessage(res.error),
          attemptsLeft: res.attemptsLeft ?? null,
          cooldown: await cooldownLeft(env, user.id, "reset"),
          mailerDown,
        }),
        400
      );
    }
    const now = nowIso();
    await run(env, "UPDATE users SET password_hash = ?, session_epoch = COALESCE(session_epoch, 0) + 1, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?", [
      await hashPassword(password),
      now,
      now,
      user.id,
    ]);
    return redirect("/login?ok=" + encodeURIComponent("تم تغيير كلمة السر. سجل دخول بكلمة السر الجديدة."));
  }

  if (path === "/login") {
    if (method === "GET") {
      const user = await currentUser(env, request);
      if (user) return redirect(isVerified(user) ? homeFor(user) : "/verify");
      const mode = url.searchParams.get("mode") === "signup" ? "signup" : "login";
      return html(
        authPage({
          mode,
          google: googleReady,
          open: await signupOpen(env),
          code: (url.searchParams.get("code") || "").trim().toUpperCase(),
          notice: url.searchParams.get("ok") || "",
        })
      );
    }
    const form = await readForm(request);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const ip = clientIp(request) || "unknown";
    const failKeys = ["email:" + email, "ip:" + ip];
    const lockedUntil = await loginLockedUntil(env, failKeys);
    if (lockedUntil > Date.now()) {
      const mins = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000));
      return html(
        authPage({ mode: "login", google: googleReady, error: `محاولات دخول كتير على الحساب ده. جرّب تاني بعد ${mins} دقيقة.`, values: { email } }),
        429
      );
    }
    const user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      await loginFailed(env, failKeys);
      return html(authPage({ mode: "login", google: googleReady, error: "البريد أو كلمة المرور غلط.", values: { email } }), 401);
    }
    await loginCleared(env, failKeys);
    if (user.status !== "active") {
      return html(authPage({ mode: "login", google: googleReady, error: "الحساب موقوف. كلم الإدارة.", values: { email } }), 403);
    }
    const cookie = setCookie(COOKIE, await signSession(secret(env), user.id, Number(user.session_epoch) || 0));
    if (!isVerified(user)) return redirect("/verify", { "set-cookie": cookie });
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
    if (exists) {
      // رد عام: مش بنقول إن البريد مسجل قبل كده.
      return html(
        authPage({
          mode: "signup",
          google: googleReady,
          open: openSignup,
          code: invite,
          notice: "لو البريد ده مش مستخدم قبل كده، الحساب اتعمل وهتلاقي كود التأكيد في بريدك.",
          values: { email, name },
        })
      );
    }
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
    const cookie = setCookie(COOKIE, await signSession(secret(env), id, 0));
    const sent = await sendCode(env, { user: created, purpose: "verify", request });
    const q = sent.ok && (sent.delivered || mailerDown) ? "sent=1" : sent.ok ? "sent=1&err=" + encodeURIComponent("الحساب اتعمل، بس الكود مش اتبعت — خدمة البريد فيها مشكلة. جرّب \"ابعت كود جديد\" أو كلّم الدعم.") : "err=" + encodeURIComponent(codeMessage(sent.error));
    return redirect("/verify?" + q, { "set-cookie": cookie });
  }

  if (path === "/logout") {
    try {
      const sess = await verifySession(secret(env), parseCookies(request)[COOKIE]);
      if (sess && sess.uid) await bumpSessionEpoch(env, sess.uid);
    } catch {}
    return redirect("/", { "set-cookie": clearCookie(COOKIE) });
  }

  return null;
}
