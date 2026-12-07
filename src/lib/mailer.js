// إرسال البريد. المزوّد الحالي Brevo، وأي مزوّد تاني بعد كده بيتغيّر هنا وبس.
// لو مفيش مفتاح، الإرسال بيتم تسجيله في اللوج وبيتمسك كـ "مش متوصل" — مش بنقول إنه اتبعت.
import { APP_NAME } from "../config.js";

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export function mailerStatus(env) {
  const key = String(env.BREVO_API_KEY || "").trim();
  return {
    ready: Boolean(key),
    mode: key ? "live" : "log",
    from: String(env.MAIL_FROM || "no-reply@suly.cloud").trim(),
    fromName: String(env.MAIL_FROM_NAME || APP_NAME).trim(),
  };
}

export async function sendMail(env, { to, subject, html, text = "" }) {
  const st = mailerStatus(env);
  if (!st.ready) {
    console.log(`[mail:log-mode] to=${to} subject=${subject}\n${text || html}`);
    return { ok: false, mode: "log", error: "mailer_not_configured" };
  }
  try {
    const res = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "api-key": String(env.BREVO_API_KEY).trim(),
      },
      body: JSON.stringify({
        sender: { email: st.from, name: st.fromName },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text || undefined,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("mailer failed", res.status, body.slice(0, 300));
      return { ok: false, mode: "live", status: res.status, error: "mailer_send_failed" };
    }
    return { ok: true, mode: "live" };
  } catch (err) {
    console.error("mailer error", err && err.message);
    return { ok: false, mode: "live", error: "mailer_network" };
  }
}
