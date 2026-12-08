// إرسال البريد. Resend هو المزوّد الأساسي، وBrevo بديل لو موجود، وغيرهم بيتغيّر هنا وبس.
// لو مفيش مفتاح، الإرسال بيتسجل في اللوج وبيتمسك كـ "مش متوصل" — مش بنقول إنه اتبعت.
import { APP_NAME } from "../config.js";

const RESEND_URL = "https://api.resend.com/emails";
const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export function mailerStatus(env) {
  const resend = String(env.RESEND_API_KEY || "").trim();
  const brevo = String(env.BREVO_API_KEY || "").trim();
  const provider = resend ? "resend" : brevo ? "brevo" : "";
  return {
    ready: Boolean(provider),
    provider: provider || "none",
    mode: provider ? "live" : "log",
    from: String(env.MAIL_FROM || "no-reply@suly.cloud").trim(),
    fromName: String(env.MAIL_FROM_NAME || APP_NAME).trim(),
    replyTo: String(env.MAIL_REPLY_TO || "support@suly.cloud").trim(),
  };
}

async function resendAttempt(env, st, { to, subject, html, text }) {
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${String(env.RESEND_API_KEY).trim()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: `${st.fromName} <${st.from}>`,
      to: [to],
      reply_to: st.replyTo,
      subject,
      html,
      text: text || undefined,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("resend failed", res.status, JSON.stringify(body).slice(0, 300));
    const retryable = res.status >= 500 || res.status === 429;
    return { ok: false, mode: "live", provider: "resend", status: res.status, error: body?.message || body?.name || "mailer_send_failed", detail: body, retryable };
  }
  return { ok: true, mode: "live", provider: "resend", status: res.status, id: body?.id || "" };
}

async function sendViaResend(env, st, msg) {
  try {
    let out = await resendAttempt(env, st, msg);
    // إعادة محاولة واحدة على العطل المؤقت (5xx/429). الأخطاء الدائمة (401/422) مش بتتكرر.
    if (!out.ok && out.retryable) {
      await new Promise((r) => setTimeout(r, 600));
      out = await resendAttempt(env, st, msg);
    }
    return out;
  } catch (err) {
    console.error("resend network error", err && err.message);
    return { ok: false, mode: "live", provider: "resend", error: "mailer_network" };
  }
}

async function sendViaBrevo(env, st, { to, subject, html, text }) {
  const res = await fetch(BREVO_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "api-key": String(env.BREVO_API_KEY).trim(),
    },
    body: JSON.stringify({
      sender: { email: st.from, name: st.fromName },
      replyTo: { email: st.replyTo },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text || undefined,
    }),
  });
  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    console.error("brevo failed", res.status, raw.slice(0, 300));
    return { ok: false, mode: "live", provider: "brevo", status: res.status, error: "mailer_send_failed" };
  }
  return { ok: true, mode: "live", provider: "brevo", status: res.status };
}

export async function sendMail(env, { to, subject, html, text = "" }) {
  const st = mailerStatus(env);
  if (!st.ready) {
    console.log(`[mail:log-mode] to=${to} subject=${subject}\n${text || html}`);
    return { ok: false, mode: "log", provider: "none", error: "mailer_not_configured" };
  }
  try {
    if (st.provider === "resend") return await sendViaResend(env, st, { to, subject, html, text });
    return await sendViaBrevo(env, st, { to, subject, html, text });
  } catch (err) {
    console.error("mailer error", err && err.message);
    return { ok: false, mode: "live", provider: st.provider, error: "mailer_network" };
  }
}
