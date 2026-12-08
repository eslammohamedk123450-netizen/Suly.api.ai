// كل حاجة الدخول والتسجيل هنا. عشان استبدال النظام (مثلاً Supabase) يبقى في مكان واحد.
import { one, all, run, newId, nowIso } from "../lib/db.js";
import { maskKey } from "../lib/keys.js";
import { hashPassword, verifyPassword, signSession, verifySession, generateApiKey, sha256Hex } from "../lib/auth.js";
import { html, redirect, parseCookies, setCookie, clearCookie, readForm } from "../lib/http.js";
import { errorPage } from "../ui/pages.js";
import { signupOpen, consumeInvite, ensureUserInvite } from "../lib/invites.js";
import { authPage, forgotPage, codePage } from "./pages.js";
import { handleGoogle } from "./google.js";
import { issueCode, verifyCode, cooldownLeft, MAX_ATTEMPTS } from "../lib/emailcodes.js";
import { takeRateToken } from "../lib/ratelimit.js";
import { sendMail, mailerStatus } from "../lib/mailer.js";
import { verifyEmail, resetEmail } from "../ui/emails.js";

const COOKIE = "suly_session";
// رسالة واحدة صادقة لما الكود ميت ابعتش — بدل ما الصفحة تقول "الكود في بريدك" وهو مش في البريد.
const MAIL_FAIL_MSG =
  "الكود مش اتبعت — خدمة البريد فيها مشكلة دلوقتي. اضغط «ابعت كود جديد» تحت، ولو ما وصلش كلّم الدعم من صفحة الدعم.";

export function secret(env) {
  const v = env && env.SESSION_SECRET;
  if (!v) throw new Error("SESSION_SECRET مش متظبط على السيرفر — الخدمة بتقف بدل ما تشتغل بسر ضعيف.");
  return v;
}

// حماية كلمة السر من التخمين: تأخير مضاعف على (IP + الحساب) بدل قفل مطلق.
// كده اللي يعرف بريد حد ما يقدرش يقفله من IP تاني، وحساب الأدمن ما يتقفلش خالص (أقصى تأخير دقيقة).
const LOGIN_SOFT_FAILS = 3;
const LOGIN_MAX_WAIT_MS = 15 * 60 * 1000;
const LOGIN_ADMIN_MAX_WAIT_MS = 60 * 1000;

function loginBackoffMs(fails, { admin = false } = {}) {
  const n = Number(fails) || 0;
  if (n < LOGIN_SOFT_FAILS) return 0;
  const step = Math.min(6, n - LOGIN_SOFT_FAILS);
  return Math.min(2000 * Math.pow(2, step), admin ? LOGIN_ADMIN_MAX_WAIT_MS : LOGIN_MAX_WAIT_MS);
}

/** مدة الانتظار الباقية على المفتاح ده بالمللي ثانية. */
async function loginWaitMs(env, key, opts = {}) {
  let row = null;
  try {
    row = await one(env, "SELECT count, last_at FROM login_fails WHERE key = ?", [key]);
  } catch {
    return 0;
  }
  if (!row) return 0;
  const wait = loginBackoffMs(row.count, opts);
  if (!wait) return 0;
  const last = Date.parse(row.last_at || "") || 0;
  return Math.max(0, last + wait - Date.now());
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

/** عدّاد نافذة زمنية في D1 (نفس جدول rate_limits) — بيرجع { ok, retryAfter }. */
async function bumpCounter(env, key, windowSec, limit) {
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const w = Math.floor(now / windowMs);
  const k = key + ":" + w;
  const retryAfter = Math.max(1, Math.ceil(((w + 1) * windowMs - now) / 1000));
  try {
    const res = await env.DB.prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`
    )
      .bind(k, String(w))
      .all();
    const used = Number((res?.results && res.results[0] && res.results[0].count) || 1);
    return { ok: used <= limit, used, limit, retryAfter };
  } catch {
    return { ok: true, used: 0, limit, retryAfter };
  }
}

/**
 * تطبيع البريد: NFC، حروف صغيرة، ورفض أي حرف مش ASCII أو أي حرف تحكم أو U+FFFD.
 * (كان بيسمح بحساب عنوانه فيه U+FFFD من UTF-8 مش صالح.)
 */
function normalizeEmail(raw) {
  const s = String(raw || "").trim().normalize("NFC").toLowerCase();
  if (!s) return "";
  if (/[\u0000-\u001F\u007F\uFFFD]/.test(s)) return "";
  if (!/^[\x20-\x7E]+$/.test(s)) return "";
  return s;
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
    // آخر الإشعارات للوحة اللي بتفتح من الجرس — استعلام واحد صغير على فهرس المستخدم.
    try {
      row.recent_notifs = await all(
        env,
        "SELECT id, kind, title, body, link, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 12",
        [uid]
      );
    } catch (e) {
      row.recent_notifs = [];
    }
    return row;
  } catch (e) {
    const row = await one(env, "SELECT * FROM users WHERE id = ?", [uid]);
    if (!row) return null;
    if ((Number(row.session_epoch) || 0) !== sess.epoch) return null;
    row.recent_notifs = [];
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
        errorPage({ title: "الحساب موقوف", message: "حسابك موقوف حاليًا. كلم الدعم.", user }),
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
  if (!sent.ok) console.log("code-mail-not-sent", purpose, user.email, sent.error || sent.mode, sent.status || "");
  return { ok: true, delivered: Boolean(sent.ok), mailError: sent.ok ? "" : sent.error || sent.mode || "mailer_failed" };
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

export async function handleAuth(request, env, url, ctx = null) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const googleReady = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const mailerDown = !mailerStatus(env).ready;

  if (path === "/auth/google/start" || path === "/auth/google/callback") {
    return await handleGoogle(request, env, url);
  }

  // كابح على مسارات الدخول والتأكيد: حد لكل IP في الدقيقة، قبل أي شغل على الداتابيز أو إرسال بريد.
  // البوتات كانت بتضرب /login و/verify و/verify/resend بالمئات، وكل ضربة بتكلف استعلام أو إيميل.
  // /login سقفه أعلى شوية لأن التأخير التدريجي (loginBackoffMs) هو اللي بيقفل التخمين؛
  // الحد هنا وظيفته يمنع الغرق مش يمنع المستخدم.
  const AUTH_POST_LIMITS = { "/login": 40, "/signup": 10, "/verify": 15, "/verify/resend": 5, "/forgot": 5 };
  if (method === "POST" && AUTH_POST_LIMITS[path]) {
    const rlIp = clientIp(request) || "unknown";
    const rl = await takeRateToken(env, `authpost:${path}:${rlIp}`, AUTH_POST_LIMITS[path], 60);
    if (!rl.ok) {
      const secs = Math.max(1, rl.retryAfter || 60);
      return html(
        errorPage({
          title: "استنى شوية",
          message: `محاولات كتير من الشبكة دي. استنى ${secs} ثانية وجرّب تاني.`,
        }),
        429,
        { "retry-after": String(secs), "cache-control": "no-store" }
      );
    }
  }

  // ---------- تأكيد البريد ----------
  if (path === "/verify") {
    const user = await currentUser(env, request);
    if (!user) return redirect("/login?err=" + encodeURIComponent("لازم تسجل دخول الأول"));
    if (isVerified(user)) return redirect("/dashboard");
    if (method === "GET") {
      const err = url.searchParams.get("err") || "";
      // المفتاح اللي اتعمل مع التسجيل بيتعرض مرة واحدة هنا وبعدها الكوكي بيتشال.
      let newKey = "";
      try {
        const raw = parseCookies(request)["suly_newkey"] || "";
        if (raw) newKey = decodeURIComponent(raw);
      } catch {}
      return html(
        codePage({
          mode: "verify",
          email: user.email,
          error: err,
          sent: url.searchParams.get("sent") === "1",
          cooldown: await cooldownLeft(env, user.id, "verify"),
          mailerDown,
          newKey,
        }),
        200,
        newKey ? { "set-cookie": clearCookie("suly_newkey") } : {}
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
    if (!sent.delivered) {
      return redirect(
        "/verify?err=" +
          encodeURIComponent(
            mailerDown ? "خدمة البريد مش متفعّلة على السيرفر دلوقتي، فالكود مش هيوصلك. كلّم الدعم." : MAIL_FAIL_MSG
          )
      );
    }
    return redirect("/verify?sent=1");
  }

  // ---------- استعادة كلمة السر ----------
  if (path === "/forgot") {
    if (method === "GET") {
      return html(forgotPage({ sent: url.searchParams.get("sent") === "1", error: url.searchParams.get("err") || "", mailerDown }));
    }
    // استعادة كلمة السر ليها كوابحها الخاصة. الكود القديم كان بيستخدم كوابح التسجيل هنا
    // (3 تسجيلات في الساعة لكل IP) وبيرجّع صفحة فيها متغيرين مش معرّفين، فكان بيرمي 500
    // لأي حد يعدّي الحد، وكمان بيستهلك رصيد تسجيل الـIP نفسه.
    try {
      const form = await readForm(request);
      const email = normalizeEmail(form.get("email"));
      const ip = clientIp(request) || "unknown";
      if (email) {
        const mailGate = await takeRateToken(env, "forgot-mail:" + email, 5, 3600);
        if (!mailGate.ok) {
          const mins = Math.max(1, Math.ceil((mailGate.retryAfter || 3600) / 60));
          return html(
            forgotPage({ sent: false, error: `طلبات كتير على البريد ده. استنى ${mins} دقيقة وجرّب تاني.`, mailerDown }),
            429,
            { "retry-after": String(mailGate.retryAfter || 3600) }
          );
        }
      }
      const ipGate = await takeRateToken(env, "forgot-ip:" + ip, 20, 3600);
      if (!ipGate.ok) {
        const mins = Math.max(1, Math.ceil((ipGate.retryAfter || 3600) / 60));
        return html(forgotPage({ sent: false, error: `محاولات كتير من الشبكة دي. استنى ${mins} دقيقة.`, mailerDown }), 429, {
          "retry-after": String(ipGate.retryAfter || 3600),
        });
      }
      const user = email ? await one(env, "SELECT * FROM users WHERE email = ?", [email]) : null;
      // نفس الرد سواء البريد موجود أو لأ، وكود الإرسال بيتم في الخلفية عشان الوقت يبقى ثابت.
      if (user) {
        const job = sendCode(env, { user, purpose: "reset", request }).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(job);
        else await job;
      }
      return redirect("/reset?email=" + encodeURIComponent(email) + "&sent=1");
    } catch (err) {
      // أي عطل غير متوقع: نفس الرد، من غير 500 ومن غير ما نكشف لو البريد موجود.
      console.log("forgot-failed", err && err.message);
      return redirect("/forgot?err=" + encodeURIComponent("حصلت مشكلة مؤقتة. جرّب تاني بعد شوية."));
    }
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
    // تغيير كلمة السر بيقطع كل الجلسات (الـepoch اللي في التوقيع) وبيوقف كل مفاتيح الـAPI،
    // وبتبعت رسالة تنبيه على البريد فيها المفاتيح اللي اتوقفت بالاسم.
    let disabledKeys = [];
    try {
      disabledKeys = await all(
        env,
        "SELECT label, key_prefix, key_last4, created_at FROM api_keys WHERE user_id = ? AND status = 'active' ORDER BY created_at",
        [user.id]
      );
    } catch {}
    try {
      await run(env, "UPDATE api_keys SET status = 'disabled' WHERE user_id = ? AND status = 'active'", [user.id]);
    } catch {}
    const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const keyRows = disabledKeys.length
      ? `<ul>${disabledKeys
          .map((k) => `<li><b>${esc(k.label || "مفتاح")}</b> — <span dir="ltr">${esc(maskKey(k))}</span> <span style="color:#666">(اتعمل ${esc(String(k.created_at || "").slice(0, 10))})</span></li>`)
          .join("")}</ul>`
      : "";
    const keysNote = disabledKeys.length
      ? `<p>المفاتيح دي اتوقفت خلاص ومش هتشتغل تاني:</p>${keyRows}
         <p>المفتاح الكامل مش محفوظ عندنا ومش ممكن نرجّعه. عشان ترجع تشتغل: افتح صفحة المفاتيح <a href="https://api.suly.cloud/keys">api.suly.cloud/keys</a>، اعمل مفتاح جديد، وحدّثه في تطبيقك أو الكود اللي بيستخدمه. وبعدها امسح المفتاح القديم من نفس الصفحة عشان القايمة تفضل نضيفة.</p>`
      : `<p>مفيش مفاتيح شغالة كانت على حسابك وقت التغيير، فمفيش حاجة اتوقفت.</p>`;
    const notice = sendMail({
      to: user.email,
      subject: disabledKeys.length ? "تم تغيير كلمة السر — ومفاتيح الـAPI اتوقفت" : "تم تغيير كلمة السر على Suly AI",
      html: `<p>كلمة سر حسابك على Suly AI اتغيرت من صفحة الاستعادة.</p>${keysNote}<p>لو مش إنت اللي عملت كده، غيّر كلمة السر فورًا وكلّم الدعم.</p>`,
    }).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(notice);
    else await notice;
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
    // المفتاح الأساسي = IP + الحساب: المحاولات من IP تانية مش بتأثر على صاحب الحساب.
    const acctKey = "acct:" + ip + "|" + email;
    const ipKey = "ip:" + ip;
    const emailKey = email ? "email:" + email : "";
    const failKeys = emailKey ? [acctKey, ipKey, emailKey] : [acctKey, ipKey];
    const user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    const isAdmin = Boolean(user && user.role === "admin");
    // أعلى تأخير من التلات مفاتيح: (IP+الحساب)، والحساب لوحده، والـIP لوحده.
    const wait = Math.max(
      await loginWaitMs(env, acctKey, { admin: isAdmin }),
      // مفتاح الحساب لوحده: تأخير قصير (دقيقة كحد أقصى) — كابح سرعة، مش قفل على صاحب الحساب.
      emailKey ? await loginWaitMs(env, emailKey, { admin: true }) : 0,
      await loginWaitMs(env, ipKey, { admin: true })
    );
    if (wait > 0) {
      const secs = Math.max(1, Math.ceil(wait / 1000));
      return html(
        authPage({
          mode: "login",
          google: googleReady,
          error: `محاولات دخول كتير. استنى ${secs} ثانية وجرّب تاني — لو ده مش إنت، جرّب بعد شوية من شبكة تانية.`,
          values: { email },
        }),
        429,
        { "retry-after": String(secs) }
      );
    }
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      await loginFailed(env, failKeys);
      return html(authPage({ mode: "login", google: googleReady, error: "البريد أو كلمة المرور غلط.", values: { email } }), 401);
    }
    await loginCleared(env, failKeys);
    if (user.status !== "active") {
      return html(authPage({ mode: "login", google: googleReady, error: "الحساب موقوف. كلم الدعم.", values: { email } }), 403);
    }
    const cookie = setCookie(COOKIE, await signSession(secret(env), user.id, Number(user.session_epoch) || 0));
    if (!isVerified(user)) return redirect("/verify", { "set-cookie": cookie });
    return redirect(homeFor(user), { "set-cookie": cookie });
  }

  if (path === "/signup") {
    const openSignup = await signupOpen(env);
    const code = (url.searchParams.get("code") || "").trim().toUpperCase();
    if (method === "GET") {
      const user = await currentUser(env, request);
      if (user) return redirect(isVerified(user) ? homeFor(user) : "/verify");
      return html(authPage({ mode: "signup", google: googleReady, open: openSignup, code }));
    }
    const form = await readForm(request);
    const email = normalizeEmail(form.get("email"));
    const password = String(form.get("password") || "");
    const name = String(form.get("name") || "").trim();
    const invite = String(form.get("invite") || "").trim().toUpperCase() || code;
    const values = { email, name };
    const fail = (msg) =>
      html(authPage({ mode: "signup", google: googleReady, open: openSignup, code: invite, error: msg, values }), 400);
    if (!email) return fail("البريد الإلكتروني فيه حروف غير مسموحة. اكتبه بحروف إنجليزية بس.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("بريد إلكتروني غير صالح.");
    if (password.length < 8) return fail("كلمة المرور لازم ٨ أحرف على الأقل.");
    const exists = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    if (exists) {
      // البريد مسجل قبل كده. الكلام القديم كان بيقول "الحساب اتعمل والكود في بريدك" من غير ما يبعت أي حاجة
      // ولا يعمل حساب — فصاحب الحساب كان بيستنى إيميل عمره ما هييجي. دلوقتي:
      // لو كلمة السر صح → ده صاحب الحساب: بندخّله ونبعتله كود التأكيد فعلًا.
      // لو كلمة السر غلط → مفيش تأكيد إن البريد موجود، وبنقول له يعمل إيه بدل وعد كاذب.
      const samePassword = password.length >= 8 ? await verifyPassword(password, exists.password_hash) : false;
      if (samePassword && exists.status === "active") {
        const cookie = setCookie(COOKIE, await signSession(secret(env), exists.id, Number(exists.session_epoch) || 0));
        if (isVerified(exists)) {
          return redirect("/dashboard?ok=" + encodeURIComponent("البريد ده مسجل عندك بالفعل — دخلت على حسابك."), { "set-cookie": cookie });
        }
        const again = await sendCode(env, { user: exists, purpose: "verify", request });
        const loc = again.ok && again.delivered ? "/verify?sent=1" : "/verify?err=" + encodeURIComponent(again.ok ? MAIL_FAIL_MSG : codeMessage(again.error));
        const headers = new Headers({ location: loc });
        headers.append("set-cookie", cookie);
        return new Response(null, { status: 303, headers });
      }
      return html(
        authPage({
          mode: "signup",
          google: googleReady,
          open: openSignup,
          code: invite,
          notice:
            "لو البريد ده عليه حساب عندك، سجّل دخول من صفحة الدخول — أو استعيد كلمة السر لو نسيتها. لو دي أول مرة تسجل، جرّب بريد تاني.",
          values: { email, name },
        })
      );
    }
    // التسجيل مفتوح: كود الدعوة اختياري وبس لما الأدمن يفعّل وضع الدعوات من اللوحة.
    if (!openSignup) {
      const check = await consumeInvite(env, invite);
      if (!check.ok) return fail(check.error);
    } else if (email) {
      // من غير دعوات: حد لكل بريد (طلب واحد كل ١٠ دقايق) + تأخير بسيط يمنع الإنشاء الجماعي.
      const mailGate = await takeRateToken(env, "signup-mail:" + email, 1, 600);
      if (!mailGate.ok) {
        return html(
          authPage({ mode: "signup", google: googleReady, open: openSignup, code, error: `طلبات تسجيل كتير على البريد ده. استنى ${Math.ceil(mailGate.retryAfter / 60)} دقيقة.` }),
          429,
          { "retry-after": String(mailGate.retryAfter) }
        );
      }
      await new Promise((r) => setTimeout(r, 800));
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

    // مفتاح جاهز من أول لحظة: بيتعمل مع الحساب، وبيتعرض مرة واحدة على صفحة التأكيد.
    let newKeyPlain = "";
    try {
      const made = generateApiKey();
      await run(
        env,
        `INSERT INTO api_keys (id, user_id, key_hash, key_prefix, key_last4, label, status, created_at, cap_micros, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 0, NULL)`,
        [newId("key_"), id, await sha256Hex(made.plain), made.prefix, made.last4, "المفتاح الأول", nowIso()]
      );
      newKeyPlain = made.plain;
    } catch {}

    const cookie = setCookie(COOKIE, await signSession(secret(env), id, 0));
    const sent = await sendCode(env, { user: created, purpose: "verify", request });
    const q = sent.ok && sent.delivered ? "sent=1" : sent.ok ? "err=" + encodeURIComponent(MAIL_FAIL_MSG) : "err=" + encodeURIComponent(codeMessage(sent.error));
    const headers = new Headers({ location: "/verify?" + q });
    headers.append("set-cookie", cookie);
    if (newKeyPlain) headers.append("set-cookie", setCookie("suly_newkey", newKeyPlain, { maxAge: 3600 }));
    return new Response(null, { status: 303, headers });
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
