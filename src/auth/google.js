// تسجيل الدخول بجوجل (OAuth 2.0 / OpenID Connect) — من غير مكتبات خارجية.
import { one, run, newId, nowIso } from "../lib/db.js";
import { signSession } from "../lib/auth.js";
import { html, redirect, parseCookies, setCookie, clearCookie } from "../lib/http.js";
import * as pages from "../ui/pages.js";
import { signupOpen, consumeInvite, ensureUserInvite } from "../lib/invites.js";
import { takeRateToken } from "../lib/ratelimit.js";

const SESSION_COOKIE = "suly_session";
const STATE_COOKIE = "suly_gstate";

function secret(env) {
  const v = env && env.SESSION_SECRET;
  if (!v) throw new Error("SESSION_SECRET مش متظبط على السيرفر.");
  return v;
}

function randHex(bytes = 16) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function clientIp(request) {
  return String(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
}

function notConfigured() {
  return html(
    pages.errorPage({
      title: "جوجل مش متظبط",
      message: "تسجيل الدخول بجوجل مش متفعّل على السيرفر ده. استخدم البريد وكلمة المرور.",
    }),
    503
  );
}

export async function handleGoogle(request, env, url) {
  const path = url.pathname;
  if (path !== "/auth/google/start" && path !== "/auth/google/callback") return null;

  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return notConfigured();

  const redirectUri = `${url.origin}/auth/google/callback`;

  // ---------- بداية التدفق ----------
  if (path === "/auth/google/start") {
    const state = randHex(16);
    const mode = url.searchParams.get("mode") === "signup" ? "signup" : "login";
    const invite = String(url.searchParams.get("code") || "").trim().toUpperCase().slice(0, 24);
    const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    target.searchParams.set("client_id", clientId);
    target.searchParams.set("redirect_uri", redirectUri);
    target.searchParams.set("response_type", "code");
    target.searchParams.set("scope", "openid email profile");
    target.searchParams.set("state", state);
    target.searchParams.set("prompt", "select_account");
    return redirect(target.toString(), {
      "set-cookie": setCookie(STATE_COOKIE, JSON.stringify({ s: state, mode, invite }), { maxAge: 600 }),
    });
  }

  // ---------- رجوع جوجل ----------
  const cookies = parseCookies(request);
  let flow = { s: "", mode: "login", invite: "" };
  // parseCookies بيفك التشفير بالفعل؛ بنجرّب القراءة المباشرة الأول وبعدين النسخة القديمة
  // اللي كانت متشفّرة مرتين، عشان أي تدفق بدأ قبل التحديث ما يقعش.
  const rawState = cookies[STATE_COOKIE] || "";
  try {
    let parsed;
    try {
      parsed = JSON.parse(rawState);
    } catch {
      parsed = JSON.parse(decodeURIComponent(rawState));
    }
    flow = { s: String(parsed.s || ""), mode: parsed.mode === "signup" ? "signup" : "login", invite: String(parsed.invite || "") };
  } catch {
    flow = { s: rawState, mode: "login", invite: "" };
  }
  const expectedState = flow.s;
  const state = url.searchParams.get("state") || "";
  const fail = (msg) =>
    html(pages.errorPage({ title: "دخول جوجل", message: msg }), 400, {
      "set-cookie": clearCookie(STATE_COOKIE),
    });

  if (!expectedState || state !== expectedState) return fail("الجلسة انتهت أو الطلب مش صالح. جرّب تدخل تاني.");
  if (url.searchParams.get("error")) return fail("جوجل رجّع خطأ قبل إكمال الدخول. جرّب تاني.");

  const code = url.searchParams.get("code") || "";
  if (!code) return fail("مفيش كود من جوجل. جرّب تاني.");

  let tokens;
  try {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    tokens = await res.json();
    if (!res.ok || !tokens.access_token) return fail("جوجل ما أكملش الدخول. جرّب تاني.");
  } catch (e) {
    console.error("google token exchange failed", e && e.message);
    return fail("مش قادرين نكلم جوجل دلوقتي. جرّب تاني.");
  }

  let profile;
  try {
    const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    profile = await res.json();
    if (!res.ok || !profile.email) return fail("مش قادرين نقرأ بيانات حساب جوجل.");
  } catch (e) {
    console.error("google userinfo failed", e && e.message);
    return fail("مش قادرين نقرأ بيانات حساب جوجل.");
  }

  const sub = String(profile.sub || "");
  const email = String(profile.email || "").trim().toLowerCase();
  const name = String(profile.name || "").trim();
  if (!sub || !email) return fail("بيانات حساب جوجل ناقصة.");
  // الحساب التلقائي مسموح بس لو جوجل نفسه أكّد البريد.
  if (profile.email_verified !== true) return fail("بريد حساب جوجل مش متأكد منه.");

  // 1) حساب مربوط بجوجل قبل كده
  let user = await one(env, "SELECT * FROM users WHERE google_id = ?", [sub]);

  // 2) حساب موجود بنفس البريد: نربطه بس لو الحساب متأكد منه بالفعل.
  // لو الحساب لسه مش متأكد، أي حد يقدر يعمل حساب ببريد غيره وينتظر صاحبه يدخل بجوجل — فبنرفض الربط التلقائي.
  if (!user) {
    user = await one(env, "SELECT * FROM users WHERE email = ?", [email]);
    if (user && !user.email_verified_at) {
      return fail(
        "البريد ده عليه حساب على البوابة لسه مش متأكد. سجّل دخول بكلمة السر الأول وأكد بريدك، وبعدها دخول جوجل هيربط بالحساب تلقائيًا."
      );
    }
    if (user) {
      await run(env, "UPDATE users SET google_id = ?, updated_at = ? WHERE id = ?", [sub, nowIso(), user.id]);
      user.google_id = sub;
    }
  }

  // 3) مفيش حساب: بنعمل واحد على طول — من صفحة الدخول أو صفحة إنشاء الحساب.
  // (وضع الدعوات بيفضل بيفرض الكود على اللي جاي من صفحة إنشاء الحساب بس.)
  if (!user) {
    const open = await signupOpen(env);
    let usedCode = null;
    if (!open) {
      // التسجيل مقفول بكود دعوة: اللي جاي من صفحة إنشاء الحساب لازم كود صح،
      // واللي جاي من صفحة الدخول بحساب جوجل متأكد منه بيدخل على طول (طلب المالك).
      if (flow.mode === "signup") {
        const check = await consumeInvite(env, flow.invite);
        if (!check.ok) {
          return fail(`${check.error} ارجع لصفحة "إنشاء حساب" واكتب الكود الصح، وبعدها جرّب جوجل تاني.`);
        }
        usedCode = check.code;
      } else if (flow.invite) {
        const check = await consumeInvite(env, flow.invite);
        if (check.ok) usedCode = check.code;
      }
    }

    // نفس حدود التسجيل العادي: ٣ من نفس الشبكة في الساعة، ١٠ من نفس الدومين،
    // وطلب واحد كل ١٠ دقايق لنفس البريد — عشان جوجل ما يبقاش طريق لإنشاء حسابات بالجملة.
    const ip = clientIp(request) || "unknown";
    const ipGate = await takeRateToken(env, "signup-ip:" + ip, 3, 3600);
    if (!ipGate.ok) return fail(`محاولات تسجيل كتير من الشبكة دي. استنى ${Math.ceil(ipGate.retryAfter / 60)} دقيقة.`);
    const domain = (email.split("@")[1] || "").trim();
    if (domain) {
      const domGate = await takeRateToken(env, "signup-dom:" + domain, 10, 3600);
      if (!domGate.ok) return fail("عدد حسابات كتير اتفتح من دومين البريد ده في وقت قصير. جرّب بعد شوية.");
    }
    const mailGate = await takeRateToken(env, "signup-mail:" + email, 1, 600);
    if (!mailGate.ok) return fail(`طلبات تسجيل كتير على البريد ده. استنى ${Math.ceil(mailGate.retryAfter / 60)} دقيقة.`);

    // نفس افتراضيات التسجيل العادي: رصيد صفر، مفيش مفاتيح، مفيش حد يومي.
    // البريد متأكد منه جوجل، فالحساب بيدخل على اللوحة على طول.
    const id = newId("usr_");
    const now = nowIso();
    await run(
      env,
      `INSERT INTO users (id, email, name, password_hash, role, status, balance_micros, daily_cap_micros, invite_code, google_id, email_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'user', 'active', 0, 0, ?, ?, ?, ?, ?)`,
      [id, email, name || email.split("@")[0], `google-only$${sub}`, usedCode, sub, now, now, now]
    );
    user = await one(env, "SELECT * FROM users WHERE id = ?", [id]);
    await ensureUserInvite(env, user);
    // سجل إداري: الحساب ده اتعمل بجوجل من غير كلمة سر.
    try {
      await run(env, "INSERT INTO admin_log (id, actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
        newId("log_"), "google", "google-signup", user.id, `${email} · ${flow.mode}${usedCode ? " · invite " + usedCode : ""}`, nowIso(),
      ]);
    } catch {}
  }

  if (user.status !== "active") return fail("الحساب ده متوقف. كلم الإدارة.");

  const res = redirect("/dashboard");
  res.headers.append("set-cookie", setCookie(SESSION_COOKIE, await signSession(secret(env), user.id, Number(user.session_epoch) || 0)));
  res.headers.append("set-cookie", clearCookie(STATE_COOKIE));
  return res;
}
