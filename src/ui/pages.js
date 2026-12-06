import { shell, flashFromUrl, codeBlock } from "./layout.js";
import { escapeHtml } from "../lib/http.js";
import { fmtUsd, fmtUsdAuto, fmtTokens } from "../lib/money.js";
import { APP_NAME, BRAND } from "../config.js";

const ICONS = {
  key: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="16" r="3.2"/><path d="M10.6 13.6 20 4.2"/><path d="M16.6 7.6l2.4 2.4"/><path d="M14 10.2l2.4 2.4"/></svg>',
  gauge: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4.2-4.6"/><circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>',
  model: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.2"/><path d="M12 12v8"/></svg>',
};

export function landing({ models }) {
  const cards = models
    .map(
      (m) => `<div class="card feature">
        <div class="ico">${ICONS.model}</div>
        <h3>${escapeHtml(m.label)}</h3>
        <p class="small muted">${escapeHtml(m.description || "")}</p>
        <div class="mono small" style="color:#CFC6FF">${escapeHtml(m.name)}</div>
      </div>`
    )
    .join("");
  const body = `
  <section class="hero">
    <span class="pill">بوابة موديلات — ${escapeHtml(BRAND)}</span>
    <h1>وصول للموديلات<br>بمفاتيحك</h1>
    <p class="lead">سجّل، خُد مفتاح API، وابدأ تبعت طلباتك على موديلاتنا بأسماء ثابتة.</p>
    <div class="cta">
      <a class="btn btn-primary" href="/signup">إنشاء حساب بكود دعوة</a>
      <a class="btn" href="/docs">شوف التوثيق</a>
    </div>
  </section>
  <section style="margin-top:26px">
    <div class="sec-title"><h2>الموديلات المتاحة</h2><a href="/docs" class="small">التوثيق الكامل</a></div>
    <div class="grid c2">${cards}</div>
  </section>`;
  return shell({ title: "الرئيسية", body });
}

export function signupPage({ error = "", values = {}, google = false, open = false } = {}) {
  const googleBtn = google
    ? `<div class="card" style="margin-bottom:14px">
        <a class="btn btn-primary" id="gbtn" href="/auth/google/start?mode=signup" style="width:100%;text-align:center">إنشاء حساب بجوجل</a>
        <p class="small muted" style="margin-top:8px">${open ? "من غير كلمة مرور ومن غير كود دعوة." : "من غير كلمة مرور — هتحتاج كود الدعوة اللي في الفورم تحت."}</p>
      </div>
      <script>
        (function () {
          var b = document.getElementById("gbtn");
          if (!b) return;
          b.addEventListener("click", function (e) {
            var f = document.querySelector('input[name="invite"]');
            var code = f && f.value ? f.value.trim() : "";
            if (code) b.href = "/auth/google/start?mode=signup&code=" + encodeURIComponent(code);
          });
        })();
      </script>`
    : "";
  const body = `
  <div style="max-width:520px;margin:20px auto">
    <h1>إنشاء حساب</h1>
    <p class="muted">${open ? "التسجيل مفتوح دلوقتي — اعمل حسابك على طول." : `التسجيل بكود دعوة. لو مفيش معاك كود، اطلبه من أي حد عنده حساب على ${escapeHtml(BRAND)}.`}</p>
    ${error ? `<div class="flash err">${escapeHtml(error)}</div>` : ""}
    ${googleBtn}
    <div class="card">
      <form method="post" action="/signup">
        <label for="name">الاسم</label>
        <input id="name" name="name" value="${escapeHtml(values.name || "")}" placeholder="اسمك" autocomplete="name">
        <label for="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" value="${escapeHtml(values.email || "")}" placeholder="you@example.com" autocomplete="email" required>
        <label for="password">كلمة المرور</label>
        <input id="password" name="password" type="password" placeholder="٨ أحرف على الأقل" autocomplete="new-password" required>
        <label for="invite">كود الدعوة${open ? " (مش مطلوب)" : ""}</label>
        <input id="invite" name="invite" value="${escapeHtml(values.invite || "")}" placeholder="مثال: ABCD2345" dir="ltr" style="text-align:left"${open ? "" : " required"}>
        <div style="margin-top:20px"><button class="btn btn-primary" type="submit" style="width:100%">إنشاء الحساب</button></div>
      </form>
    </div>
    <p class="small muted center" style="margin-top:14px">عندك حساب؟ <a href="/login">دخول</a></p>
  </div>`;
  return shell({ title: "إنشاء حساب", body, active: "signup" });
}

export function loginPage({ error = "", email = "", google = false } = {}) {
  const body = `
  <div style="max-width:460px;margin:20px auto">
    <h1>دخول</h1>
    <p class="muted">ادخل ببريدك وكلمة المرور.</p>
    ${error ? `<div class="flash err">${escapeHtml(error)}</div>` : ""}
    <div class="card">
      <form method="post" action="/login">
        <label for="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" value="${escapeHtml(email)}" autocomplete="email" required>
        <label for="password">كلمة المرور</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required>
        <div style="margin-top:20px"><button class="btn btn-primary" type="submit" style="width:100%">دخول</button></div>
      </form>
    </div>
    ${google ? `<div style="margin-top:14px"><a class="btn" href="/auth/google/start" style="width:100%;display:block;text-align:center">الدخول بحساب جوجل</a></div>` : ""}
    <p class="small muted center" style="margin-top:14px">مفيش حساب؟ <a href="/signup">إنشاء حساب بكود دعوة</a></p>
  </div>`;
  return shell({ title: "دخول", body, active: "login" });
}

export function setupPage({ error = "" } = {}) {
  const body = `
  <div style="max-width:520px;margin:20px auto">
    <h1>إعداد أول حساب إدارة</h1>
    <p class="muted">الصفحة دي بتظهر مرة واحدة بس، ولحد ما يبقى فيه حساب واحد في النظام. اللي هيتعمل هنا هو مدير البوابة.</p>
    ${error ? `<div class="flash err">${escapeHtml(error)}</div>` : ""}
    <div class="card">
      <form method="post" action="/setup">
        <label for="name">الاسم</label>
        <input id="name" name="name" placeholder="اسمك">
        <label for="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <label for="password">كلمة المرور</label>
        <input id="password" name="password" type="password" placeholder="١٠ أحرف على الأقل" autocomplete="new-password" required>
        <label for="setup_token">رمز الإعداد (لو مُفعّل على السيرفر)</label>
        <input id="setup_token" name="setup_token" placeholder="اختياري" dir="ltr" style="text-align:left">
        <div style="margin-top:20px"><button class="btn btn-primary" type="submit" style="width:100%">إنشاء حساب الإدارة</button></div>
      </form>
    </div>
  </div>`;
  return shell({ title: "إعداد", body, showNav: false });
}

export function dashboardPage({ user, keys = [], todaySpend, totals, recent, models, baseUrl, invite = null, inviteLink = "", newKey = null, flash = "" }) {
  const activeKeys = keys.filter((k) => k.status === "active");
  const capPct = user.daily_cap_micros > 0 ? Math.min(100, Math.round((todaySpend / user.daily_cap_micros) * 100)) : 0;
  const keyRows = keys.length
    ? keys
        .map((k) => {
          const active = k.status === "active";
          const last = k.last_used_at ? k.last_used_at.replace("T", " ").slice(0, 16) : "لسه مستخدمش";
          return `<tr>
            <td><strong>${escapeHtml(k.label || "مفتاح")}</strong></td>
            <td class="mono small">${escapeHtml(k.key_prefix)}••••</td>
            <td class="small">${escapeHtml(k.created_at.replace("T", " ").slice(0, 10))}</td>
            <td class="small">${escapeHtml(last)}</td>
            <td>${active ? '<span class="badge ok">شغال</span>' : '<span class="badge bad">متوقف</span>'}</td>
            <td>${active
              ? `<form method="post" action="/dashboard/keys/revoke" onsubmit="return confirm('تأكيد إيقاف المفتاح ده؟ الطلبات اللي بتستخدمه هتترفض على طول.')">
                   <input type="hidden" name="id" value="${escapeHtml(k.id)}" />
                   <button class="btn btn-sm" type="submit">إيقاف</button>
                 </form>`
              : '<span class="muted small">—</span>'}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش مفاتيح على حسابك لسه.</td></tr>`;
  const modelChips = models.map((m) => `<span class="badge">${escapeHtml(m.name)}</span>`).join(" ");
  const rows = recent.length
    ? recent
        .map(
          (r) => `<tr>
            <td class="mono small">${escapeHtml(r.created_at.replace("T", " ").slice(0, 16))}</td>
            <td><span class="badge">${escapeHtml(r.model)}</span></td>
            <td class="num">${fmtTokens(r.prompt_tokens)}</td>
            <td class="num">${fmtTokens(r.completion_tokens)}</td>
            <td class="num">$${fmtUsdAuto(r.cost_micros)}</td>
            <td>${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش طلبات لسه.</td></tr>`;

  const body = `
  ${flash}
  <div class="sec-title"><h1 style="margin:0">لوحتي</h1><span class="muted small">${escapeHtml(user.email)}</span></div>
  ${newKey ? `<div class="flash ok">المفتاح الجديد ظاهر تحت مرة واحدة بس. انسخه دلوقتي — مش هنقدر نعرضه تاني.</div>` : ""}
  <div class="grid c4">
    <div class="card stat"><div class="label">الرصيد الحالي</div><div class="value">$${fmtUsdAuto(user.balance_micros)}</div><div class="hint">يتحدد من الإدارة</div></div>
    <div class="card stat"><div class="label">استهلاك النهارده</div><div class="value">$${fmtUsdAuto(todaySpend)}</div>
      ${user.daily_cap_micros > 0 ? `<div class="bar"><i style="width:${capPct}%"></i></div><div class="hint">من حد $${fmtUsdAuto(user.daily_cap_micros)} يوميًا</div>` : `<div class="hint">مفيش حد يومي</div>`}
    </div>
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.count}</div><div class="hint">${fmtTokens(totals.tokens)} توكن</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">$${fmtUsdAuto(totals.spend)}</div><div class="hint">من أول يوم</div></div>
  </div>

  <div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>مفاتيح الـ API</h2><span class="muted small">${activeKeys.length} شغال من ${keys.length}</span></div>
    ${newKey ? `<div class="keybox"><code>${escapeHtml(newKey)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(newKey)}">نسخ</button></div>
      <p class="small muted" style="margin-top:8px">المفتاح ده ظاهر مرة واحدة بس. انسخه دلوقتي — مش هنقدر نعرضه تاني.</p>` : ""}
    <form method="post" action="/dashboard/keys" style="display:flex;gap:8px;margin:14px 0;flex-wrap:wrap">
      <input name="label" maxlength="40" placeholder="اسم المفتاح — مثلاً production أو test أو لابتوبي" style="flex:1;min-width:220px" />
      <button class="btn btn-primary btn-sm" type="submit">إنشاء مفتاح جديد</button>
    </form>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الاسم</th><th>المفتاح</th><th>اتعمل</th><th>آخر استخدام</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${keyRows}</tbody>
    </table></div>
    <p class="small muted" style="margin-top:10px">بيتحط في الهيدر كده: <span class="mono">Authorization: Bearer &lt;المفتاح&gt;</span>. كل مفتاح مستقل: إيقاف واحد مش بيأثر على الباقي، والمفتاح الكامل بيظهر وقت الإنشاء بس.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>كود الدعوة بتاعك</h2><span class="muted small">شاركه وخلّي غيرك يعمل حساب</span></div>
    ${invite ? `<div class="keybox"><code>${escapeHtml(invite.code)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(invite.code)}">نسخ</button></div>
      ${inviteLink ? `<div class="keybox" style="margin-top:8px"><code>${escapeHtml(inviteLink)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(inviteLink)}">نسخ الرابط</button></div>` : ""}
      <p class="small muted" style="margin-top:8px">اللي بيسجّل بكودك بيتحسب هنا: <strong>${invite.used_count || 0}</strong>.</p>` : `<p class="small muted">الكود بيظهر بعد أول تحميل للصفحة.</p>`}
  </div>

  <div class="card">
    <div class="sec-title"><h2>آخر ٢٠ طلب</h2><a class="small" href="/usage">كل الاستخدام</a></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>الموديل</th><th class="num">توكنز داخلة</th><th class="num">توكنز خارجة</th><th class="num">التكلفة</th><th>الحالة</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>الموديلات</h2>
    <p class="small muted">العنوان الأساسي: <span class="mono">${escapeHtml(baseUrl)}/v1</span></p>
    <div style="margin:12px 0">${modelChips}</div>
    <a class="btn btn-sm" href="/docs">أمثلة كود جاهزة</a>
  </div>`;
  return shell({ title: "لوحتي", user, active: "dashboard", body });
}

export function usagePage({ user, totals, todaySpend, recent, byModel, flash = "" }) {
  const rows = recent.length
    ? recent
        .map(
          (r) => `<tr>
          <td class="mono small">${escapeHtml(r.created_at.replace("T", " ").slice(0, 19))}</td>
          <td><span class="badge">${escapeHtml(r.model)}</span></td>
          <td class="num">${r.prompt_tokens}</td>
          <td class="num">${r.completion_tokens}</td>
          <td class="num">$${fmtUsdAuto(r.cost_micros)}</td>
          <td class="num">${r.latency_ms}ms</td>
          <td>${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted center">مفيش طلبات لسه.</td></tr>`;
  const modelRows = byModel.length
    ? byModel
        .map(
          (m) => `<tr><td><span class="badge">${escapeHtml(m.model)}</span></td><td class="num">${m.count}</td><td class="num">${m.tokens}</td><td class="num">$${fmtUsdAuto(m.spend)}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted center">—</td></tr>`;

  const body = `
  ${flash}
  <h1>الاستخدام</h1>
  <div class="grid c3">
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.count}</div></div>
    <div class="card stat"><div class="label">إجمالي التوكنز</div><div class="value">${fmtTokens(totals.tokens)}</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">$${fmtUsdAuto(totals.spend)}</div></div>
  </div>
  <div class="grid c2" style="margin-top:18px">
    <div class="card"><h2>النهارده</h2><div class="value" style="font-size:26px;font-weight:800">$${fmtUsdAuto(todaySpend)}</div>
      <p class="small muted" style="margin-top:6px">${user.daily_cap_micros > 0 ? `الحد اليومي $${fmtUsdAuto(user.daily_cap_micros)}` : "مفيش حد يومي مفعّل"}</p></div>
    <div class="card"><h2>الرصيد</h2><div class="value" style="font-size:26px;font-weight:800">$${fmtUsdAuto(user.balance_micros)}</div>
      <p class="small muted" style="margin-top:6px">لو وصل صفر، الطلبات بتترفض لحد ما الإدارة تضيف رصيد.</p></div>
  </div>
  <div class="card" style="margin-top:18px">
    <h2>حسب الموديل</h2>
    <table><thead><tr><th>الموديل</th><th class="num">طلبات</th><th class="num">توكنز</th><th class="num">التكلفة</th></tr></thead><tbody>${modelRows}</tbody></table>
  </div>
  <div class="card">
    <div class="sec-title"><h2>آخر ٢٠ طلب</h2><span class="small muted">كل الأوقات بتوقيت القاهرة</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>الموديل</th><th class="num">داخلة</th><th class="num">خارجة</th><th class="num">التكلفة</th><th class="num">الزمن</th><th>الحالة</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </div>`;
  return shell({ title: "الاستخدام", user, active: "usage", body });
}

export function docsPage({ user, models, baseUrl }) {
  const modelRows = models
    .map(
      (m) => `<tr>
        <td class="mono">${escapeHtml(m.name)}</td>
        <td>${escapeHtml(m.label)}</td>
        <td class="small muted">${escapeHtml(m.description || "")}</td>
        <td class="num">$${fmtUsdAuto(m.price_in)}</td>
        <td class="num">$${fmtUsdAuto(m.price_out)}</td>
      </tr>`
    )
    .join("");

  const curl = `curl ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${models[0]?.name || "suly-onyx"}",
    "messages": [
      {"role": "user", "content": "اكتب جملة ترحيب قصيرة"}
    ]
  }'`;

  const py = `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}/v1",
    api_key="sk-suly-YOUR_KEY",
)

resp = client.chat.completions.create(
    model="${models[0]?.name || "suly-onyx"}",
    messages=[{"role": "user", "content": "اكتب جملة ترحيب قصيرة"}],
)
print(resp.choices[0].message.content)`;

  const js = `const res = await fetch("${baseUrl}/v1/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": "Bearer sk-suly-YOUR_KEY",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "${models[0]?.name || "suly-onyx"}",
    messages: [{ role: "user", content: "اكتب جملة ترحيب قصيرة" }],
  }),
});
const data = await res.json();
console.log(data.choices[0].message.content);`;

  const body = `
  <h1>التوثيق</h1>
  <p class="lead" style="font-size:17px;color:#B9C4DA">البوابة بتتكلم نفس صيغة OpenAI، فبتشتغل مع أي مكتبة أو أداة بتدعم <span class="mono">base_url</span> مخصص.</p>

  <div class="grid c2" style="margin-top:18px">
    <div class="card"><h2>العنوان الأساسي</h2>${codeBlock(`${baseUrl}/v1`)}<p class="small muted" style="margin-top:10px">مسار الشات: <span class="mono">/v1/chat/completions</span> — مسار الموديلات: <span class="mono">/v1/models</span></p></div>
    <div class="card"><h2>المصادقة</h2>${codeBlock('Authorization: Bearer sk-suly-YOUR_KEY')}<p class="small muted" style="margin-top:10px">${user ? 'المفتاح بتاعك موجود في <a href="/dashboard">لوحتك</a>.' : 'المفتاح بيتولد لحسابك بعد التسجيل بكود الدعوة.'}</p></div>
  </div>

  <div class="card">
    <h2>الموديلات وأسماؤها عندنا</h2>
    <table><thead><tr><th>الاسم</th><th>الموديل</th><th>الوصف</th><th class="num">داخلة / مليون</th><th class="num">خارجة / مليون</th></tr></thead><tbody>${modelRows}</tbody></table>
    <p class="small muted" style="margin-top:10px">الأسعار بالدولار لكل مليون توكن. التكلفة بتتخصم من الرصيد بعد كل طلب.</p>
  </div>

  <div class="card"><h2>مثال curl</h2>${codeBlock(curl)}</div>
  <div class="card"><h2>مثال Python</h2>${codeBlock(py)}</div>
  <div class="card"><h2>مثال JavaScript</h2>${codeBlock(js)}</div>

  <div class="card">
    <h2>الرد</h2>
    ${codeBlock(`{
  "id": "chatcmpl-...",
  "object": "chat.completion",
  "model": "${models[0]?.name || "suly-onyx"}",
  "choices": [
    {"index": 0, "message": {"role": "assistant", "content": "..."}, "finish_reason": "stop"}
  ],
  "usage": {"prompt_tokens": 12, "completion_tokens": 40, "total_tokens": 52}
}`)}
  </div>

  <div class="card">
    <h2>الأخطاء</h2>
    <table><thead><tr><th class="num">الكود</th><th>المعنى</th><th>الحل</th></tr></thead><tbody>
      <tr><td class="num">401</td><td>مفتاح غلط أو متوقف</td><td>تأكد من المفتاح، أو ولّد واحد جديد من لوحتك.</td></tr>
      <tr><td class="num">402</td><td>الرصيد خلص</td><td>اطلب من الإدارة تضيف رصيد.</td></tr>
      <tr><td class="num">429</td><td>وصلت للحد اليومي</td><td>استنى لبكرة أو اطلب رفع الحد.</td></tr>
      <tr><td class="num">400</td><td>طلب غير صالح</td><td>راجع اسم الموديل وصيغة الرسائل.</td></tr>
      <tr><td class="num">502</td><td>مشكلة عند مزوّد الموديل</td><td>جرّب تاني بعد لحظة.</td></tr>
    </tbody></table>
    <p class="small muted" style="margin-top:10px">الأخطاء بترجع بنفس شكل OpenAI: <span class="mono">{"error": {"message": "...", "type": "...", "code": "..."}}</span></p>
  </div>

  <div class="card">
    <h2>ملاحظات المرحلة الأولى</h2>
    <ul class="list-reset small muted">
      <li>مفاتيح متعددة لكل حساب: كل مفتاح بتسمية، وتقدر توقف أي واحد لوحده من غير ما تأثر على الباقي. المفتاح الكامل بيظهر وقت الإنشاء بس.</li>
      <li>الردود غير متدفقة (non-streaming) في المرحلة دي.</li>
      <li>مفيش دفع داخل الموقع — الرصيد بيتضاف من الإدارة.</li>
    </ul>
  </div>`;
  return shell({ title: "التوثيق", user, active: "docs", body });
}

export function adminPage({ admin, users, invites, totals, flash = "", newInvite = null, open = false }) {
  const userRows = users.length
    ? users
        .map(
          (u) => `<tr>
          <td><div>${escapeHtml(u.name || "—")} ${u.role === "admin" ? '<span class="badge warn">أدمن</span>' : ""}</div><div class="small muted mono">${escapeHtml(u.email)}</div></td>
          <td>${u.status === "active" ? '<span class="badge ok">شغال</span>' : '<span class="badge bad">موقوف</span>'}</td>
          <td class="num">$${fmtUsdAuto(u.balance_micros)}</td>
          <td class="num">$${fmtUsdAuto(u.today_spend || 0)}</td>
          <td class="num">${u.daily_cap_micros > 0 ? "$" + fmtUsdAuto(u.daily_cap_micros) : "—"}</td>
          <td class="num">${u.request_count || 0} · $${fmtUsdAuto(u.total_spend || 0)}</td>
          <td>
            <div class="actions">
              <form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/balance">
                <input name="amount" placeholder="10" dir="ltr" required>
                <button class="btn-ok" type="submit">إضافة</button>
              </form>
              <form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/cap">
                <input name="cap" placeholder="0" dir="ltr">
                <button type="submit">حد</button>
              </form>
              ${u.role === "admin" ? "" : `<form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/status">
                <input type="hidden" name="status" value="${u.status === "active" ? "disabled" : "active"}">
                <button class="${u.status === "active" ? "btn-danger" : "btn-ok"}" type="submit">${u.status === "active" ? "إيقاف" : "تشغيل"}</button>
              </form>`}
            </div>
          </td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted center">مفيش مستخدمين.</td></tr>`;

  const inviteRows = invites.length
    ? invites
        .map(
          (i) => `<tr>
          <td class="mono">${escapeHtml(i.code)}</td>
          <td class="small muted">${escapeHtml(i.note || "—")}</td>
          <td class="num">${i.used_count}/${i.max_uses}</td>
          <td>${i.revoked ? '<span class="badge bad">ملغي</span>' : i.used_count >= i.max_uses ? '<span class="badge warn">مستخدم</span>' : '<span class="badge ok">متاح</span>'}</td>
          <td class="mono small">${escapeHtml(i.created_at.slice(0, 10))}</td>
          <td>${i.revoked ? "" : `<form method="post" action="/admin/invites/${escapeHtml(i.code)}/revoke"><button class="btn btn-sm btn-danger" type="submit">إلغاء</button></form>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش أكواد دعوة. اعمل واحد عشان تقدر تسجّل مستخدمين.</td></tr>`;

  const body = `
  ${flash}
  ${newInvite ? `<div class="flash ok">كود دعوة جديد: <span class="mono" style="font-size:16px">${escapeHtml(newInvite)}</span></div>` : ""}
  <div class="sec-title"><h1 style="margin:0">لوحة الأدمن</h1><span class="muted small">${escapeHtml(admin.email)}</span></div>
  <div class="card" style="margin-bottom:18px">
    <div class="sec-title"><h2>التسجيل</h2><span class="badge ${open ? "ok" : ""}">${open ? "مفتوح للكل" : "بكود دعوة بس"}</span></div>
    <p class="small muted">${open ? "أي حد يقدر يعمل حساب من غير كود." : "كل مستخدم عنده كود دعوة شخصي بيقدر يشاركه."}</p>
    <form method="post" action="/admin/signup-mode">
      <input type="hidden" name="open" value="${open ? "0" : "1"}">
      <button class="btn ${open ? "" : "btn-primary"}" type="submit">${open ? "رجّعه بكود دعوة بس" : "افتح التسجيل للكل"}</button>
    </form>
  </div>
  <div class="grid c4">
    <div class="card stat"><div class="label">المستخدمين</div><div class="value">${totals.users}</div></div>
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.requests}</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">$${fmtUsdAuto(totals.spend)}</div></div>
    <div class="card stat"><div class="label">إجمالي الأرصدة</div><div class="value">$${fmtUsdAuto(totals.balances)}</div><div class="hint">المتبقي عند المستخدمين</div></div>
  </div>

  <div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>المستخدمون</h2><span class="small muted">الرصيد بالدولار — الحد اليومي ٠ = بدون حد</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>المستخدم</th><th>الحالة</th><th class="num">الرصيد</th><th class="num">النهارده</th><th class="num">الحد اليومي</th><th class="num">طلبات · إجمالي</th><th></th></tr></thead>
      <tbody>${userRows}</tbody>
    </table></div>
  </div>

  <div class="card">
    <div class="sec-title"><h2>أكواد الدعوة</h2></div>
    <form method="post" action="/admin/invites" class="row" style="margin-bottom:14px">
      <input name="note" placeholder="ملاحظة (اختياري)">
      <input name="max_uses" placeholder="عدد الاستخدامات" value="1" dir="ltr" style="text-align:left;max-width:160px">
      <button class="btn btn-primary" type="submit">توليد كود</button>
    </form>
    <table><thead><tr><th>الكود</th><th>ملاحظة</th><th class="num">الاستخدام</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${inviteRows}</tbody></table>
  </div>`;
  return shell({ title: "لوحة الأدمن", user: admin, active: "admin", body });
}

export function errorPage({ title, message, user = null }) {
  const body = `<div class="card center" style="max-width:560px;margin:40px auto"><h1>${escapeHtml(title)}</h1><p class="muted">${escapeHtml(message)}</p><a class="btn btn-primary" href="/">الرئيسية</a></div>`;
  return shell({ title, user, body });
}
