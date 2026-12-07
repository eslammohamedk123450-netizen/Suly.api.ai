// قوالب البريد — جداول + CSS مضمّن بس، من غير أي <style> أو JavaScript، عشان Gmail وOutlook.
// نفس هوية suly.cloud: أبيض، أزرق #4D6BFE، لوجو، عربي RTL.
import { APP_NAME, BRAND } from "../config.js";
import { escapeHtml } from "../lib/http.js";

const LOGO = "https://suly.cloud/logo.png";
const SITE = "https://suly.cloud";
// روابط الإجراءات (تأكيد البريد / استعادة كلمة السر) لازم تروح على التطبيق نفسه،
// مش على موقع التسويق. suly.cloud صفحة تعريفية ومفيهاش /verify ولا /forgot.
const APP_URL = "https://api.suly.cloud";

function wrap({ title, intro, code, note, footer, cta }) {
  return `<!doctype html>
<html lang="ar" dir="rtl" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${escapeHtml(title)}</title>
</head>
<body dir="rtl" style="margin:0;padding:0;background-color:#F4F7FE;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(title)} — ${escapeHtml(APP_NAME)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F4F7FE;border-collapse:collapse">
  <tr>
    <td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;border-collapse:collapse">

        <!-- الهيدر -->
        <tr>
          <td align="right" dir="rtl" style="background-color:#FFFFFF;border:1px solid #E3E7F2;border-bottom:0;border-radius:16px 16px 0 0;padding:20px 24px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" dir="rtl" style="border-collapse:collapse">
              <tr>
                <td valign="middle" style="padding-left:12px">
                  <img src="${LOGO}" width="44" height="44" alt="${escapeHtml(APP_NAME)}" style="display:block;width:44px;height:44px;border:1px solid #E3E7F2;border-radius:12px;background-color:#FFFFFF">
                </td>
                <td valign="middle" dir="rtl" style="font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:17px;font-weight:700;color:#1B2334;line-height:1.4">
                  ${escapeHtml(APP_NAME)}
                  <div style="font-size:12px;font-weight:500;color:#5F6571;padding-top:2px">${escapeHtml(BRAND)}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- المحتوى -->
        <tr>
          <td align="right" dir="rtl" style="background-color:#FFFFFF;border-right:1px solid #E3E7F2;border-left:1px solid #E3E7F2;padding:8px 24px 4px">
            <h1 style="margin:0 0 10px;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:22px;line-height:1.4;font-weight:700;color:#1B2334">${escapeHtml(title)}</h1>
            <p style="margin:0 0 20px;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:15px;line-height:1.9;color:#4A5468">${intro}</p>
          </td>
        </tr>

        <!-- الكود -->
        <tr>
          <td align="center" dir="ltr" style="background-color:#FFFFFF;border-right:1px solid #E3E7F2;border-left:1px solid #E3E7F2;padding:2px 24px 6px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">
              <tr>
                <td align="center" style="background-color:#F1F5FD;border:1px solid #D9DFEF;border-radius:14px;padding:18px 28px;font-family:'Courier New',Courier,monospace;font-size:36px;line-height:1.1;font-weight:700;letter-spacing:6px;color:#1B2334;mso-line-height-rule:exactly">${escapeHtml(code)}</td>
              </tr>
            </table>
            <p style="margin:10px 0 0;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:12px;line-height:1.8;color:#5F6571;direction:rtl">الكود فوق ٦ أرقام — اكتبه في صفحة التأكيد على الموقع.</p>
          </td>
        </tr>

        <!-- زر واحد -->
        <tr>
          <td align="center" dir="rtl" style="background-color:#FFFFFF;border-right:1px solid #E3E7F2;border-left:1px solid #E3E7F2;padding:18px 24px 6px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">
              <tr>
                <td align="center" bgcolor="#4D6BFE" style="border-radius:10px">
                  <a href="${cta.href}" target="_blank" style="display:inline-block;padding:13px 30px;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px">${escapeHtml(cta.label)}</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- ملاحظات -->
        <tr>
          <td align="right" dir="rtl" style="background-color:#FFFFFF;border-right:1px solid #E3E7F2;border-left:1px solid #E3E7F2;padding:14px 24px 24px">
            <p style="margin:0 0 8px;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:13px;line-height:1.9;color:#5F6571">${note}</p>
            <p style="margin:0;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:13px;line-height:1.9;color:#5F6571">${footer}</p>
          </td>
        </tr>

        <!-- الفوتر -->
        <tr>
          <td align="right" dir="rtl" style="background-color:#FFFFFF;border:1px solid #E3E7F2;border-top:0;border-radius:0 0 16px 16px;padding:16px 24px 22px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">
              <tr>
                <td align="right" dir="rtl" style="border-top:1px solid #E3E7F2;padding-top:14px;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:12px;line-height:1.9;color:#5F6571">
                  <b style="color:#1B2334">${escapeHtml(APP_NAME)}</b> — ${escapeHtml(BRAND)}<br>
                  الرسالة دي اتبعتت لأن حد طلب كود على البريد ده. الكود صالح ١٠ دقايق ومستخدم مرة واحدة.<br>
                  محتاج مساعدة؟<br><a href="mailto:support@suly.cloud" dir="ltr" style="color:#3B56D9;text-decoration:none;display:inline-block">support@suly.cloud</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <tr>
          <td align="center" dir="rtl" style="padding:16px 8px 0;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;font-size:11px;line-height:1.8;color:#8A93A5">
            <a href="${SITE}" target="_blank" style="color:#8A93A5;text-decoration:none">suly.cloud</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export function verifyEmail({ code, email }) {
  return {
    subject: `كود تأكيد بريدك — ${APP_NAME}`,
    text: `كود تأكيد بريدك في ${APP_NAME}: ${code}\nالكود صالح ١٠ دقايق ومستخدم مرة واحدة.\nافتح ${APP_URL}/verify\nلو مش إنت اللي طلبت الكود تجاهل الرسالة. الدعم: support@suly.cloud`,
    html: wrap({
      title: "أكد بريدك الإلكتروني",
      intro: `أهلًا بك في <b style="color:#1B2334">${escapeHtml(APP_NAME)}</b><br>اكتب الكود ده في صفحة التأكيد عشان نفعّل حسابك<br><span dir="ltr" style="color:#1B2334">${escapeHtml(email)}</span>`,
      code,
      note: "الكود صالح ١٠ دقايق ومستخدم مرة واحدة بس. لو الوقت خلص، اطلب كود جديد من نفس الصفحة.",
      footer: "لو مش إنت اللي طلبت الكود تجاهل الرسالة — مفيش أي تغيير بيحصل من غير الكود.",
      cta: { href: `${APP_URL}/verify`, label: "افتح Suly AI" },
    }),
  };
}

export function resetEmail({ code, email }) {
  return {
    subject: `كود استعادة كلمة السر — ${APP_NAME}`,
    text: `كود استعادة كلمة السر في ${APP_NAME}: ${code}\nالكود صالح ١٠ دقايق ومستخدم مرة واحدة.\nافتح ${APP_URL}/forgot\nلو مش إنت اللي طلبت الاستعادة تجاهل الرسالة. الدعم: support@suly.cloud`,
    html: wrap({
      title: "استعادة كلمة السر",
      intro: `وصلنا طلب لتغيير كلمة السر على حساب <span dir="ltr" style="color:#1B2334">${escapeHtml(email)}</span>.<br>اكتب الكود ده في صفحة الاستعادة واختار كلمة سر جديدة.`,
      code,
      note: "الكود صالح ١٠ دقايق ومستخدم مرة واحدة بس.",
      footer: "لو مش إنت اللي طلبت الاستعادة تجاهل الرسالة — كلمة سرك مش هتتغير من غير الكود.",
      cta: { href: `${APP_URL}/forgot`, label: "افتح Suly AI" },
    }),
  };
}
