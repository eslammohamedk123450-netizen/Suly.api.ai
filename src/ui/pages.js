import { shell, flashFromUrl, codeBlock } from "./layout.js";
import { escapeHtml } from "../lib/http.js";
import { fmtUsd, fmtUsdAuto, fmtEgp, fmtEgpNumber, fmtEgpAuto, fmtEgpRaw, fmtWhen, fmtTokens } from "../lib/money.js";
import { APP_NAME, BRAND } from "../config.js";

const ICONS = {
  key: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="16" r="3.2"/><path d="M10.6 13.6 20 4.2"/><path d="M16.6 7.6l2.4 2.4"/><path d="M14 10.2l2.4 2.4"/></svg>',
  gauge: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4.2-4.6"/><circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>',
  model: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.2"/><path d="M12 12v8"/></svg>',
};

const ICON_WALLET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/></svg>';
const ICON_CHART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 19V9M10 19V5M16 19v-6M21 19H3"/></svg>';
const ICON_BOLT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>';
const ICON_COIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5h4a1.5 1.5 0 0 1 0 3h-4"/></svg>';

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

export function dashboardPage({ user, keys = [], todaySpend, totals, recent, models, daily = [], baseUrl, invite = null, inviteLink = "", newKey = null, flash = "" }) {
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
            <td class="small hide-sm">${escapeHtml(k.created_at.replace("T", " ").slice(0, 10))}</td>
            <td class="small hide-sm">${escapeHtml(last)}</td>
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
            <td class="num hide-sm">${fmtTokens(r.prompt_tokens)}</td>
            <td class="num hide-sm">${fmtTokens(r.completion_tokens)}</td>
            <td class="num">${fmtEgpAuto(r.cost_micros)}</td>
            <td class="hide-sm">${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش طلبات لسه.</td></tr>`;

  const body = `
  ${flash}
  <div class="sec-title"><h1 style="margin:0">لوحتي</h1><span class="muted small">${escapeHtml(user.email)}</span></div>
  ${newKey ? `<div class="flash ok">المفتاح الجديد ظاهر تحت مرة واحدة بس. انسخه دلوقتي — مش هنقدر نعرضه تاني.</div>` : ""}
  <div class="grid c2">
    <div class="card stat"><div class="ico">${ICON_WALLET}</div><div class="body"><div class="label">الرصيد الحالي</div><div class="value">${fmtEgpAuto(user.balance_micros)}</div><div class="hint">يتحدد من الإدارة</div></div></div>
    <div class="card stat"><div class="ico">${ICON_CHART}</div><div class="body"><div class="label">استهلاك النهارده</div><div class="value">${fmtEgpAuto(todaySpend)}</div>
      ${user.daily_cap_micros > 0 ? `<div class="bar"><i style="width:${capPct}%"></i></div><div class="hint">من حد ${fmtEgpAuto(user.daily_cap_micros)} يوميًا</div>` : `<div class="hint">مفيش حد يومي</div>`}
    </div></div>
    <div class="card stat"><div class="ico">${ICON_BOLT}</div><div class="body"><div class="label">إجمالي الطلبات</div><div class="value">${totals.count}</div><div class="hint">${fmtTokens(totals.tokens)} توكن</div></div></div>
    <div class="card stat"><div class="ico">${ICON_COIN}</div><div class="body"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(totals.spend)}</div><div class="hint">من أول يوم</div></div></div>
  </div>

  ${daily.length ? `<div class="card chart-card">
    <div class="sec-title" style="margin:0"><h2 style="font-size:17px">الاستهلاك آخر ٧ أيام</h2><span class="muted small">${fmtEgpAuto(daily.reduce((a, b) => a + b.spend, 0))}</span></div>
    <div class="chart">${daily.map((d) => {
      const max = Math.max(...daily.map((x) => x.spend), 1);
      const h = Math.max(4, Math.round((d.spend / max) * 100));
      const label = d.day.slice(5).replace("-", "/");
      return `<div class="col"><span class="v">${d.spend > 0 ? fmtEgpAuto(d.spend) : ""}</span><i style="height:${h}%"></i><span class="d">${label}</span></div>`;
    }).join("")}</div>
  </div>` : ""}

  ${newKey ? `<div class="card" style="margin-bottom:18px"><div class="sec-title"><h2>مفتاحك الجديد</h2></div>
    <div class="keybox"><code>${escapeHtml(newKey)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(newKey)}">نسخ</button></div>
    <p class="small muted" style="margin-top:8px">ظاهر مرة واحدة بس — انسخه دلوقتي.</p></div>` : ""}
  <div class="card" style="margin-top:18px">
    <div class="sec-title" style="margin:0"><h2 style="font-size:17px">مفاتيح الـ API</h2><span class="muted small">${activeKeys.length} شغال من ${keys.length}</span><a class="btn btn-sm" href="/keys">إدارة المفاتيح</a></div>
  </div>

  ${user.role === "admin" ? `<div class="card"><div class="sec-title"><h2>لوحة التحكم</h2><a class="btn btn-sm btn-primary" href="/admin">افتح لوحة التحكم</a></div><p class="small muted">الأرصدة والمستخدمين وأكواد الدعوة.</p></div>` : ""}

  <div class="card">
    <div class="sec-title"><h2>آخر ٢٠ طلب</h2><a class="small" href="/usage">كل الاستخدام</a></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>الموديل</th><th class="num hide-sm">توكنز داخلة</th><th class="num hide-sm">توكنز خارجة</th><th class="num">التكلفة</th><th class="hide-sm">الحالة</th></tr></thead>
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
          <td class="num">${fmtEgpAuto(r.cost_micros)}</td>
          <td class="num">${r.latency_ms}ms</td>
          <td>${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted center">مفيش طلبات لسه.</td></tr>`;
  const modelRows = byModel.length
    ? byModel
        .map(
          (m) => `<tr><td><span class="badge">${escapeHtml(m.model)}</span></td><td class="num">${m.count}</td><td class="num">${m.tokens}</td><td class="num">${fmtEgpAuto(m.spend)}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted center">—</td></tr>`;

  const body = `
  ${flash}
  <h1>الاستخدام</h1>
  <div class="grid c3">
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.count}</div></div>
    <div class="card stat"><div class="label">إجمالي التوكنز</div><div class="value">${fmtTokens(totals.tokens)}</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(totals.spend)}</div></div>
  </div>
  <div class="grid c2" style="margin-top:18px">
    <div class="card"><h2>النهارده</h2><div class="value" style="font-size:26px;font-weight:800">${fmtEgpAuto(todaySpend)}</div>
      <p class="small muted" style="margin-top:6px">${user.daily_cap_micros > 0 ? `الحد اليومي ${fmtEgpAuto(user.daily_cap_micros)}` : "مفيش حد يومي مفعّل"}</p></div>
    <div class="card"><h2>الرصيد</h2><div class="value" style="font-size:26px;font-weight:800">${fmtEgpAuto(user.balance_micros)}</div>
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
        <td class="num">${Number.isFinite(m.price_in_egp) ? m.price_in_egp.toFixed(2) + " ج.م" : '<span class="badge warn">غير محدد</span>'}</td>
        <td class="num">${Number.isFinite(m.price_out_egp) ? m.price_out_egp.toFixed(2) + " ج.م" : '<span class="badge warn">غير محدد</span>'}</td>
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

  const cursorCfg = `// Cursor → Settings → Models → OpenAI API
Base URL: ${baseUrl}/v1
API Key:  sk-suly-YOUR_KEY
Model:    ${models[0]?.name || "suly-onyx"}`;

  const vscodeCfg = `// VS Code + Continue
models:
  - name: ${models[0]?.name || "suly-onyx"}
    provider: openai
    apiBase: ${baseUrl}/v1
    apiKey: sk-suly-YOUR_KEY
    model: ${models[0]?.name || "suly-onyx"}`;

  const clineCfg = `// Cline → Settings → API Provider: OpenAI Compatible
Base URL: ${baseUrl}/v1
API Key:  sk-suly-YOUR_KEY
Model ID: ${models[0]?.name || "suly-onyx"}`;

  const body = `
  <h1>التوثيق</h1>
  <p class="lead" style="font-size:17px;color:#B9C4DA">البوابة بتتكلم نفس صيغة OpenAI، فبتشتغل مع أي مكتبة أو أداة بتدعم <span class="mono">base_url</span> مخصص.</p>

  <div class="grid c2" style="margin-top:18px">
    <div class="card"><h2>العنوان الأساسي</h2>${codeBlock(`${baseUrl}/v1`)}<p class="small muted" style="margin-top:10px">مسار الشات: <span class="mono">/v1/chat/completions</span> — مسار الموديلات: <span class="mono">/v1/models</span></p></div>
    <div class="card"><h2>المصادقة</h2>${codeBlock('Authorization: Bearer sk-suly-YOUR_KEY')}<p class="small muted" style="margin-top:10px">${user ? 'المفتاح بتاعك موجود في <a href="/dashboard">لوحتك</a>.' : 'المفتاح بيتولد لحسابك بعد التسجيل بكود الدعوة.'}</p></div>
  </div>

  <div class="card">
    <h2>الموديلات وأسماؤها عندنا</h2>
    <table><thead><tr><th>الاسم</th><th>الموديل</th><th>الوصف</th><th class="num">داخلة / مليون توكن</th><th class="num">خارجة / مليون توكن</th></tr></thead><tbody>${modelRows}</tbody></table>
    <p class="small muted" style="margin-top:10px">الأسعار بالجنيه المصري لكل مليون توكن. التكلفة بتتخصم من الرصيد بعد كل طلب.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>أمثلة كود</h2><span class="muted small">كلها بتضرب على ${escapeHtml(baseUrl)}/v1</span></div>
    <div class="tabs" id="doctabs">
      <button class="on" data-tab="curl" type="button">cURL</button>
      <button data-tab="py" type="button">Python SDK</button>
      <button data-tab="js" type="button">JavaScript SDK</button>
      <button data-tab="cursor" type="button">Cursor</button>
      <button data-tab="vscode" type="button">VS Code</button>
      <button data-tab="cline" type="button">Cline</button>
    </div>
    <div data-panel="curl">${codeBlock(curl)}</div>
    <div data-panel="py" style="display:none">${codeBlock(py)}</div>
    <div data-panel="js" style="display:none">${codeBlock(js)}</div>
    <div data-panel="cursor" style="display:none">${codeBlock(cursorCfg)}</div>
    <div data-panel="vscode" style="display:none">${codeBlock(vscodeCfg)}</div>
    <div data-panel="cline" style="display:none">${codeBlock(clineCfg)}</div>
    <script>
      (function(){
        var box=document.getElementById("doctabs");
        if(!box) return;
        box.addEventListener("click",function(e){
          var b=e.target.closest("button[data-tab]"); if(!b) return;
          box.querySelectorAll("button").forEach(function(x){x.classList.remove("on")});
          b.classList.add("on");
          document.querySelectorAll("[data-panel]").forEach(function(p){
            p.style.display = p.getAttribute("data-panel")===b.getAttribute("data-tab") ? "" : "none";
          });
        });
      })();
    </script>
  </div>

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

export function adminPage({ admin, users, invites, totals, flash = "", newInvite = null, open = false, topups = [], topupHistory = [] }) {
  const userRows = users.length
    ? users
        .map(
          (u) => `<tr>
          <td><div>${escapeHtml(u.name || "—")} ${u.role === "admin" ? '<span class="badge warn">أدمن</span>' : ""}</div><div class="small muted mono">${escapeHtml(u.email)}</div></td>
          <td>${u.status === "active" ? '<span class="badge ok">شغال</span>' : '<span class="badge bad">موقوف</span>'}</td>
          <td class="num">${fmtEgpAuto(u.balance_micros)}</td>
          <td class="num">${fmtEgpAuto(u.today_spend || 0)}</td>
          <td class="num">${u.daily_cap_micros > 0 ? fmtEgpAuto(u.daily_cap_micros) : "—"}</td>
          <td class="num">${u.request_count || 0} · ${fmtEgpAuto(u.total_spend || 0)}</td>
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

  const topupRows = topups.length
    ? topups
        .map(
          (t) => `<tr>
          <td><div class="small mono">${escapeHtml(t.email || "")}</div></td>
          <td class="num">${fmtEgpRaw(t.amount_egp)} ج.م</td>
          <td class="small hide-sm" style="white-space:nowrap">${whenText(t.created_at)}</td>
          <td><div class="actions">
            <form method="post" action="/admin/topups/${escapeHtml(t.id)}/approve"><button class="btn btn-sm btn-ok" type="submit">موافقة</button></form>
            <form method="post" action="/admin/topups/${escapeHtml(t.id)}/reject"><button class="btn btn-sm btn-danger" type="submit">رفض</button></form>
          </div></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted center">مفيش طلبات شحن معلقة.</td></tr>`;

  const topupHistoryRows = topupHistory
    .map(
      (t) => `<tr>
      <td class="small mono">${escapeHtml(t.email || "")}</td>
      <td class="num">${fmtEgpRaw(t.amount_egp)} ج.م</td>
      <td>${
        t.status === "approved"
          ? '<span class="badge ok">اتوافق</span>'
          : t.status === "rejected"
          ? '<span class="badge bad">مرفوض</span>'
          : '<span class="badge">ملغي</span>'
      }</td>
      <td class="small hide-sm" style="white-space:nowrap">${whenText(t.decided_at)}</td>
    </tr>`
    )
    .join("");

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
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(totals.spend)}</div></div>
    <div class="card stat"><div class="label">إجمالي الأرصدة</div><div class="value">${fmtEgpAuto(totals.balances)}</div><div class="hint">المتبقي عند المستخدمين</div></div>
  </div>

  <div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>المستخدمون</h2><span class="small muted">الرصيد بالجنيه المصري — الحد اليومي ٠ = بدون حد</span></div>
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

export function keysPage({ user, keys = [], newKey = null, flash = "" }) {
  const activeKeys = keys.filter((k) => k.status === "active");
  const cards = keys.length
    ? keys
        .map((k) => {
          const active = k.status === "active";
          const last = k.last_used_at ? k.last_used_at.replace("T", " ").slice(0, 16) : "—";
          const spend = k.spend_micros || 0;
          const requests = k.request_count || 0;
          const cap = user.daily_cap_micros || 0;
          const pct = cap > 0 ? Math.min(100, Math.round((spend / cap) * 100)) : 0;
          return `<div class="keycard">
            <div class="top">
              <span class="badge ${active ? "ok" : "bad"}">${active ? "نشط" : "متوقف"}</span>
              <span class="name">${escapeHtml(k.label || "مفتاح")}</span>
            </div>
            <div class="mono small muted">${escapeHtml(k.key_prefix)}••••</div>
            <div class="meta">
              <div><span class="k">الطلبات</span><span class="mono">${requests}</span></div>
              <div><span class="k">آخر استخدام</span><span class="mono small">${escapeHtml(last)}</span></div>
              <div><span class="k">اتعمل</span><span class="mono small">${escapeHtml(k.created_at.slice(0, 10))}</span></div>
              <div><span class="k">الاستهلاك</span><span class="mono">${fmtEgpAuto(spend)}</span></div>
            </div>
            ${cap > 0 ? `<div class="bar"><i style="width:${pct}%"></i></div><div class="small muted" style="margin-top:5px">من سقف يومي ${fmtEgpAuto(cap)} على مستوى الحساب</div>` : `<div class="small muted">مفيش سقف يومي على الحساب</div>`}
            <div class="foot">
              <form method="post" action="/keys/rename">
                <input type="hidden" name="id" value="${escapeHtml(k.id)}">
                <input name="label" maxlength="40" value="${escapeHtml(k.label || "")}" aria-label="اسم المفتاح">
                <button class="btn btn-sm" type="submit">حفظ الاسم</button>
              </form>
              ${active ? `<form method="post" action="/keys/revoke" onsubmit="return confirm('تأكيد إيقاف المفتاح ده؟')"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="btn btn-sm btn-danger" type="submit">إيقاف</button></form>` : ""}
            </div>
          </div>`;
        })
        .join("")
    : `<div class="card"><p class="small muted center" style="margin:14px 0">مفيش مفاتيح لسه. اعمل أول مفتاح.</p></div>`;

  const body = `
  ${flash}
  <div class="sec-title"><h1 style="margin:0">مفاتيح API</h1><span class="muted small">${activeKeys.length} شغال من ${keys.length}</span></div>
  <p class="small muted" style="margin-bottom:14px">أنشئ مفاتيحك واطلع على دليل الربط.</p>
  ${newKey ? `<div class="card" style="margin-bottom:14px"><div class="sec-title"><h2>مفتاحك الجديد</h2></div>
    <div class="keybox"><code>${escapeHtml(newKey)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(newKey)}">نسخ</button></div>
    <p class="small muted" style="margin-top:8px">ظاهر مرة واحدة بس — انسخه دلوقتي.</p></div>` : ""}
  <div class="card" style="margin-bottom:14px">
    <form method="post" action="/keys/create" style="display:flex;gap:8px;flex-wrap:wrap">
      <input name="label" maxlength="40" placeholder="اسم المفتاح — production أو test" style="flex:1;min-width:200px" />
      <button class="btn btn-primary btn-sm" type="submit">+ إنشاء مفتاح</button>
    </form>
  </div>
  ${cards}
  <p class="small muted" style="margin-top:12px">بيتحط في الهيدر كده: <span class="mono">Authorization: Bearer &lt;المفتاح&gt;</span>.</p>`;
  return shell({ title: "المفاتيح", user, active: "keys", body });
}

export function accountPage({ user, invite = null, inviteLink = "", flash = "" }) {
  const body = `
  ${flash}
  <div class="sec-title"><h1 style="margin:0">الحساب</h1></div>
  <div class="card">
    <div class="sec-title"><h2>بياناتك</h2></div>
    <table>
      <tr><td class="muted small" style="width:150px">الاسم</td><td>${escapeHtml(user.name || "—")}</td></tr>
      <tr><td class="muted small" style="width:150px">البريد</td><td class="mono small">${escapeHtml(user.email)}</td></tr>
      <tr><td class="muted small" style="width:150px">الرصيد</td><td class="num">${fmtEgpAuto(user.balance_micros)}</td></tr>
      <tr><td class="muted small" style="width:150px">الحد اليومي</td><td class="num">${user.daily_cap_micros > 0 ? fmtEgpAuto(user.daily_cap_micros) : "—"}</td></tr>
    </table>
  </div>
  <div class="card">
    <div class="sec-title"><h2>كود الدعوة بتاعك</h2><span class="muted small">شاركه وخلّي غيرك يعمل حساب</span></div>
    ${invite ? `<div class="keybox"><code>${escapeHtml(invite.code)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(invite.code)}">نسخ</button></div>
      ${inviteLink ? `<div class="keybox" style="margin-top:8px"><code>${escapeHtml(inviteLink)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(inviteLink)}">نسخ الرابط</button></div>` : ""}
      <p class="small muted" style="margin-top:8px">اللي بيسجّل بكودك: <strong>${invite.used_count || 0}</strong>.</p>` : ""}
  </div>
  <div class="card">
    <div class="sec-title"><h2>الخروج</h2><a class="btn btn-sm" href="/logout">خروج من الحساب</a></div>
  </div>`;
  return shell({ title: "الحساب", user, active: "account", body });
}

const CAP_TAGS = {
  speed: "سرعة عالية",
  long_context: "سياق طويل",
  reasoning: "تفكير عميق",
  coding: "برمجة ووكلاء",
  arabic: "عربي متقن",
  vision: "يفهم الصور",
};

const STRENGTHS = {
  speed: "ردود سريعة، مناسب للشات والمهام اليومية والتلخيص.",
  long_context: "بيستوعب محادثات ومستندات طويلة من غير ما يضيع السياق.",
  reasoning: "بيحلل المسألة خطوة خطوة قبل ما يرد.",
  coding: "قوي في كتابة ومراجعة الكود وتشغيل الوكلاء.",
  arabic: "أداء عالي في العربية، فصحى ولهجات.",
  vision: "بيقدر يقرأ الصور اللي تبعتها مع الطلب.",
};

const FAMILY_ICON = {
  onyx: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l7 5-7 13L5 8z"/><path d="M5 8h14"/></svg>',
  apex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l3.2 6.4 7 1-5 4.9 1.2 7-6.4-3.4L5.6 22l1.2-7-5-4.9 7-1z"/></svg>',
};

const MODEL_CSS = `<style>
  .mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(268px,1fr));gap:16px;margin-top:18px}
  .mcard{position:relative;border:1px solid rgba(255,255,255,.07);border-radius:18px;background:linear-gradient(180deg,rgba(124,92,255,.06),rgba(255,255,255,.015));padding:18px;display:flex;flex-direction:column;gap:14px;min-height:280px;box-shadow:0 0 0 1px rgba(124,92,255,.05),0 18px 40px -28px rgba(124,92,255,.55);transition:border-color .15s ease,box-shadow .15s ease}
  .mcard:hover{border-color:rgba(124,92,255,.45);box-shadow:0 0 0 1px rgba(124,92,255,.18),0 22px 46px -26px rgba(124,92,255,.7)}
  .mtop{display:flex;align-items:center;gap:10px}
  .mfam{width:34px;height:34px;flex:0 0 34px;border-radius:11px;display:grid;place-items:center;color:#fff;background:linear-gradient(145deg,#8B6BFF,#5B7CFF)}
  .mfam svg{width:18px;height:18px}
  .mfam-name{display:flex;flex-direction:column;line-height:1.15}
  .mfam-name b{font-size:13.5px}
  .mfam-name span{font-size:11.5px;color:var(--muted)}
  .mbadge{margin-inline-start:auto;font-size:11px;padding:4px 10px;border-radius:999px;background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--text)}
  .mprice-hero{display:flex;flex-direction:column;gap:2px}
  .mprice-hero .big{font-size:26px;font-weight:800;letter-spacing:-.5px}
  .mprice-hero .unit{font-size:11.5px;color:var(--muted)}
  .mpair{display:flex;gap:18px;border-top:1px solid rgba(255,255,255,.06);padding-top:12px}
  .mpair>div{display:flex;flex-direction:column;gap:2px}
  .mpair .plabel{font-size:11px;color:var(--muted)}
  .mpair b{font-size:13.5px}
  .mtags{display:flex;flex-wrap:wrap;gap:6px}
  .mtag{font-size:11px;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);color:var(--muted)}
  .mfoot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto}
  .mgradient{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 18px;border-radius:11px;font-weight:700;font-size:13px;color:#fff;background:linear-gradient(135deg,#8B6BFF,#5B7CFF);box-shadow:0 8px 22px -12px rgba(124,92,255,.9)}
  .mlink{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--muted)}
  .mlink:hover{color:var(--text)}
  @media(max-width:700px){.mcard{min-height:0}.mprice-hero .big{font-size:23px}}
</style>`;

function familyMark(m, families) {
  const fam = families.find((f) => f.name === m.family) || {};
  const icon = FAMILY_ICON[m.family] || FAMILY_ICON.onyx;
  const level = m.level ? `مستوى ${m.level}` : "";
  return `<div class="mfam">${icon}</div>
    <div class="mfam-name"><b>${escapeHtml(fam.label || m.family || "Suly")}</b><span>${escapeHtml(level)}</span></div>`;
}

function badgesFor(models) {
  const priced = models.filter((m) => Number.isFinite(m.price_in_egp));
  let cheapest = null;
  if (priced.length) cheapest = priced.reduce((a, b) => (b.price_in_egp < a.price_in_egp ? b : a)).name;
  const maxLevel = Math.max(...models.map((m) => parseFloat(m.level) || 0));
  const newest = models.find((m) => (parseFloat(m.level) || 0) === maxLevel);
  const fastest = models.find((m) => (m.capabilities || []).includes("speed"));
  const out = {};
  for (const m of models) {
    if (cheapest && m.name === cheapest) out[m.name] = "الأرخص";
    else if (newest && m.name === newest.name) out[m.name] = "جديد";
    else if (fastest && m.name === fastest.name) out[m.name] = "الأسرع";
  }
  return out;
}

function priceHero(m) {
  const hasIn = Number.isFinite(m.price_in_egp);
  const hasOut = Number.isFinite(m.price_out_egp);
  const big = hasIn ? `${m.price_in_egp.toFixed(2)}` : hasOut ? `${m.price_out_egp.toFixed(2)}` : "—";
  const unit = hasIn || hasOut ? "ج.م لكل مليون توكن" : "السعر بيتحدد قريبًا";
  return `<div class="mprice-hero"><span class="big">${big}</span><span class="unit">${unit}</span></div>`;
}

function pricePair(m) {
  const inP = Number.isFinite(m.price_in_egp) ? `${m.price_in_egp.toFixed(2)} ج.م` : "—";
  const outP = Number.isFinite(m.price_out_egp) ? `${m.price_out_egp.toFixed(2)} ج.م` : "—";
  return `<div class="mpair">
    <div><span class="plabel">إدخال</span><b>${inP}</b></div>
    <div><span class="plabel">إخراج</span><b>${outP}</b></div>
  </div>`;
}

export function modelsPage({ user, families = [], models = [] }) {
  const badges = badgesFor(models);
  const cards = models
    .map((m) => {
      const tags = (m.capabilities || []).map((c) => `<span class="mtag">${CAP_TAGS[c] || escapeHtml(c)}</span>`).join("");
      const badge = badges[m.name] ? `<span class="mbadge">${badges[m.name]}</span>` : "";
      return `<div class="mcard">
        <div class="mtop">${familyMark(m, families)}${badge}</div>
        ${priceHero(m)}
        ${pricePair(m)}
        <div class="mtags">${tags || '<span class="mtag">—</span>'}</div>
        <div class="mfoot">
          <a class="mgradient" href="/playground?model=${encodeURIComponent(m.name)}">تجربة</a>
          <a class="mlink" href="/models/${encodeURIComponent(m.name)}">تفاصيل <span aria-hidden="true">←</span></a>
        </div>
      </div>`;
    })
    .join("");

  const body = `${MODEL_CSS}
  <div class="sec-title"><h1 style="margin:0">الموديلات</h1><span class="muted small">${models.length} موديل</span></div>
  <p class="small muted">كل موديل اسمه ثابت عندنا. السعر بالجنيه لكل مليون توكن، ومفتاح واحد بيشتغل على كل الموديلات.</p>
  <div class="mgrid">${cards || '<div class="card"><p class="small muted center">مفيش موديلات متاحة دلوقتي.</p></div>'}</div>`;
  return shell({ title: "الموديلات", user, active: "models", body });
}

export function modelDetailPage({ user, model, siblings = [], families = [], baseUrl }) {
  const tags = (model.capabilities || []).map((c) => `<span class="mtag">${CAP_TAGS[c] || escapeHtml(c)}</span>`).join("");
  const strengths = (model.capabilities || [])
    .map((c) => `<li>${STRENGTHS[c] || escapeHtml(c)}</li>`)
    .join("");
  const deep = (model.capabilities || []).includes("reasoning");
  const modelId = model.name;
  const py = `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}/v1",
    api_key="sk-suly-YOUR_KEY",
)

r = client.chat.completions.create(
    model="${modelId}",
    messages=[{"role": "user", "content": "اكتب لي فكرة مشروع"}],
)
print(r.choices[0].message.content)`;
  const js = `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${baseUrl}/v1",
  apiKey: "sk-suly-YOUR_KEY",
});

const r = await client.chat.completions.create({
  model: "${modelId}",
  messages: [{ role: "user", content: "اكتب لي فكرة مشروع" }],
});
console.log(r.choices[0].message.content);`;
  const curl = `curl ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-suly-YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "messages": [{"role": "user", "content": "اكتب لي فكرة مشروع"}]
  }'`;
  const similar = siblings.length
    ? siblings
        .map(
          (m) => `<a class="scard" href="/models/${encodeURIComponent(m.name)}">
            <span style="font-weight:700">${escapeHtml(m.label)}</span>
            <span class="mono small muted">${escapeHtml(m.name)}</span>
            <span class="small muted">${escapeHtml(m.description || "")}</span>
          </a>`
        )
        .join("")
    : '<p class="small muted">مفيش نماذج تانية في العائلة دي.</p>';

  const extra = `<style>
    .scard{display:flex;flex-direction:column;gap:4px;border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:14px;background:linear-gradient(180deg,rgba(124,92,255,.06),rgba(255,255,255,.015));color:inherit}
    .blogstrip{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid var(--accent-line);background:var(--accent-soft);border-radius:14px;padding:14px 16px;margin-top:18px;flex-wrap:wrap}
    .dhero{display:flex;flex-direction:column;gap:14px;border:1px solid rgba(255,255,255,.07);border-radius:18px;padding:18px;background:linear-gradient(180deg,rgba(124,92,255,.07),rgba(255,255,255,.015));margin-bottom:14px}
  </style>`;

  const body = `${MODEL_CSS}${extra}
  <a class="small muted" href="/models">→ كل الموديلات</a>
  <div class="sec-title" style="margin-top:10px"><h1 style="margin:0">${escapeHtml(model.label)}</h1></div>
  <p class="small muted">${escapeHtml(model.description || "")}</p>

  <div class="dhero">
    <div class="mtop" style="gap:10px">${familyMark(model, families)}</div>
    <div style="display:flex;gap:28px;align-items:center;flex-wrap:wrap">
      ${priceHero(model)}
      ${pricePair(model)}
    </div>
  </div>

  <div class="card">
    <div class="sec-title"><h2>معرّف الموديل</h2></div>
    ${codeBlock(modelId)}
    <p class="small muted">استخدم المعرّف ده زي ما هو في حقل <span class="mono">model</span>.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>بيتفوق في إيه</h2></div>
    <div class="mtags" style="display:flex;gap:6px;flex-wrap:wrap">${tags || '<span class="muted small">—</span>'}</div>
    <ul class="small muted" style="margin:12px 0 0;padding-inline-start:20px">${strengths || "<li>—</li>"}</ul>
  </div>

  <div class="card">
    <div class="sec-title"><h2>موديل تفكير عميق؟</h2><span class="badge ${deep ? "ok" : ""}">${deep ? "أيوه" : "لأ"}</span></div>
    <p class="small">${deep
      ? "أيوه — الموديل ده بيحسب خطوات التفكير قبل ما يكتب الرد. التوكنز اللي بيصرفها في التفكير بتتحسب على سعر الإخراج، فخلّي بالك من التكلفة في الطلبات الطويلة."
      : "لأ — بيرد على طول من غير سلسلة تفكير مطوّلة، وده بيخليه أسرع وأرخص في الاستخدام اليومي."}</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>السعر</h2><span class="small muted">لكل مليون توكن، بالجنيه المصري</span></div>
    <p class="small muted">مفتاح واحد لكل النماذج — نفس المفتاح بيشتغل على كل موديلات سولي، من غير ما تعمل مفتاح جديد لكل موديل.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>المكتبات الرسمية</h2><span class="small muted">متوافق مع OpenAI SDK</span></div>
    <h3 class="small" style="margin:6px 0">Python</h3>${codeBlock(py)}
    <h3 class="small" style="margin:14px 0 6px">JavaScript</h3>${codeBlock(js)}
    <h3 class="small" style="margin:14px 0 6px">cURL</h3>${codeBlock(curl)}
  </div>

  <div class="card">
    <div class="sec-title"><h2>جرّب قبل ما تبني</h2><a class="mgradient" href="/playground?model=${encodeURIComponent(model.name)}">افتح التجربة</a></div>
    <p class="small muted">اكتب رسالة وشوف الرد والتكلفة بالجنيه قبل ما تكتب سطر كود.</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>نماذج مشابهة</h2></div>
    <div class="grid c2">${similar}</div>
  </div>

  <a class="blogstrip" href="/models">
    <span class="small">اقرأ أيضًا من المدونة: مقارنات أفضل نماذج الذكاء الاصطناعي لدينا</span>
    <span class="btn btn-sm">اقرأ</span>
  </a>`;
  return shell({ title: model.label, user, active: "models", body });
}

export function playgroundPage({ user, models }) {
  const options = models
    .map((m) => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)} — ${escapeHtml(m.label)}</option>`)
    .join("");
  const body = `
  <div class="sec-title"><h1 style="margin:0">التجربة السريعة</h1><span class="muted small">جرّب الموديلات من غير كود</span></div>
  <div class="card" style="margin-bottom:12px">
    <label for="pg-model">الموديل</label>
    <select id="pg-model">${options}</select>
  </div>
  <div class="card">
    <div class="chat" id="pg-chat">
      <div class="chat-empty" id="pg-empty">اكتب رسالتك وابدأ المحادثة</div>
    </div>
    <form id="pg-form" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
      <input id="pg-input" placeholder="اكتب رسالتك (Enter للإرسال)" style="flex:1;min-width:200px" autocomplete="off" />
      <button class="btn btn-primary" type="submit" id="pg-send">إرسال</button>
    </form>
    <p class="small muted" style="margin-top:8px" id="pg-note">الاستهلاك بيتخصم من رصيدك زي الـ API بالظبط.</p>
  </div>
  <script>
    (function(){
      var form=document.getElementById("pg-form"), input=document.getElementById("pg-input"),
          chat=document.getElementById("pg-chat"), empty=document.getElementById("pg-empty"),
          send=document.getElementById("pg-send"), note=document.getElementById("pg-note"),
          model=document.getElementById("pg-model"), history=[];
      function bubble(cls, text){
        if(empty){empty.remove();empty=null;}
        var d=document.createElement("div"); d.className="msg "+cls; d.textContent=text; chat.appendChild(d); return d;
      }
      form.addEventListener("submit", async function(e){
        e.preventDefault();
        var text=(input.value||"").trim(); if(!text) return;
        input.value=""; bubble("user", text);
        history.push({role:"user", content:text});
        send.disabled=true; var wait=bubble("bot","...");
        try{
          var r=await fetch("/playground",{method:"POST",headers:{"content-type":"application/json"},
            body:JSON.stringify({model:model.value, messages:history})});
          var j=await r.json();
          if(!r.ok){ wait.textContent = j.error && j.error.message ? j.error.message : "حصل خطأ."; return; }
          wait.textContent=j.text;
          history.push({role:"assistant", content:j.text});
          note.textContent = "التكلفة " + j.cost_egp + " — التوكنز: " + j.usage.prompt_tokens + " داخل / " + j.usage.completion_tokens + " خارج — الرصيد المتبقي " + j.balance_egp;
        }catch(err){ wait.textContent="مش قادرين نوصل للسيرفر."; }
        finally{ send.disabled=false; input.focus(); }
      });
    })();
  </script>`;
  return shell({ title: "التجربة", user, active: "playground", body });
}

// ---------- الرصيد والشحن ----------

const TOPUP_STATUS = {
  pending: ['<span class="badge warn">قيد المراجعة</span>', "مستني موافقة الإدارة"],
  approved: ['<span class="badge ok">اتوافق</span>', "الرصيد اتضاف"],
  rejected: ['<span class="badge bad">مرفوض</span>', "الإدارة رفضت الطلب"],
  canceled: ['<span class="badge">ملغي</span>', "إنت لغيت الطلب"],
};

function topupBadge(status) {
  return (TOPUP_STATUS[status] || TOPUP_STATUS.pending)[0];
}
function topupHint(status) {
  return (TOPUP_STATUS[status] || TOPUP_STATUS.pending)[1];
}

const EGP_UNIT = '<span style="font-size:15px;font-weight:600;color:var(--muted)">ج.م</span>';

/** خلية وقت: التاريخ فوق والساعة تحت، عشان الجدول يفضل جوه الكارت على الموبايل */
function whenText(iso) {
  return `<span dir="ltr">${escapeHtml(fmtWhen(iso))}</span>`;
}

function whenCell(iso) {
  const parts = fmtWhen(iso).split(" ");
  const d = parts[0] || "";
  const t = parts[1] || "";
  return `<span dir="ltr" style="white-space:nowrap">${escapeHtml(d)}</span><br><span dir="ltr" style="white-space:nowrap">${escapeHtml(t)}</span>`;
}

export function billingPage({ user, todaySpend = 0, recent = [], packages = [], pending = null, lastDecided = null, flash = "" }) {
  const cap = Number(user.daily_cap_micros) || 0;
  const capPct = cap > 0 ? Math.min(100, Math.round((todaySpend / cap) * 100)) : 0;

  const pendingCard = pending
    ? `<div class="card">
        <div class="sec-title"><h2>طلب شحن قيد المراجعة</h2>${topupBadge("pending")}</div>
        <table>
          <tr><td class="muted small" style="width:170px">المبلغ المطلوب</td><td><strong>${fmtEgpRaw(pending.amount_egp)} ج.م</strong></td></tr>
          <tr><td class="muted small">اتطلب</td><td class="small" style="white-space:nowrap">${whenText(pending.created_at)}</td></tr>
          <tr><td class="muted small">الحالة</td><td class="small muted">${topupHint("pending")} — الرصيد مش هيتغير لحد ما القرار يطلع.</td></tr>
        </table>
        <form method="post" action="/billing/topup/cancel" style="margin-top:14px" onsubmit="return confirm('تأكيد إلغاء طلب الشحن؟')">
          <input type="hidden" name="id" value="${escapeHtml(pending.id)}">
          <button class="btn btn-sm" type="submit">إلغاء الطلب</button>
        </form>
      </div>`
    : "";

  const lastCard =
    !pending && lastDecided
      ? `<div class="card">
          <div class="sec-title"><h2>آخر طلب شحن</h2>${topupBadge(lastDecided.status)}</div>
          <p class="small" style="margin:0"><strong>${fmtEgpRaw(lastDecided.amount_egp)} ج.م</strong> — ${escapeHtml(
          topupHint(lastDecided.status)
        )} <span class="muted">(${whenText(lastDecided.decided_at || lastDecided.created_at)})</span></p>
        </div>`
      : "";

  const packageCards = packages
    .map(
      (p) => `<div class="card stat">
        <div class="label">باكدج شحن</div>
        <div class="value">${fmtEgpRaw(p.egp)} ${EGP_UNIT}</div>
        <form method="post" action="/billing/topup" style="margin-top:14px">
          <input type="hidden" name="package" value="${escapeHtml(p.id)}">
          <button class="btn btn-sm ${pending ? "" : "btn-primary"}" type="submit" style="width:100%"${pending ? " disabled" : ""}>اطلب شحن</button>
        </form>
      </div>`
    )
    .join("");

  const chargeRows = recent.length
    ? recent
        .map(
          (r) => `<tr>
          <td class="mono small">${whenCell(r.created_at)}</td>
          <td><span class="badge" style="white-space:nowrap">${escapeHtml(r.model)}</span></td>
          <td class="num hide-sm">${fmtTokens((r.prompt_tokens || 0) + (r.completion_tokens || 0))}</td>
          <td class="num">${fmtEgp(r.cost_micros)}</td>
          <td>${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted center">مفيش عمليات لسه — أول طلب هيتخصم من الرصيد هيظهر هنا.</td></tr>`;

  const body = `
  ${flash}
  <div class="sec-title"><h1 style="margin:0">الرصيد والشحن</h1><span class="muted small">${escapeHtml(user.email)}</span></div>
  <p class="muted">كل المبالغ بالجنيه المصري. مفيش دفع بالكارت على الموقع: بتطلب شحن، والإدارة بتراجع الطلب، وأول ما توافق المبلغ بيظهر في رصيدك.</p>

  <div class="grid c3">
    <div class="card stat">
      <div class="label">الرصيد الحالي</div>
      <div class="value">${fmtEgpNumber(user.balance_micros)} ${EGP_UNIT}</div>
      <div class="hint">متاح للطلبات دلوقتي</div>
    </div>
    <div class="card stat">
      <div class="label">استهلاك النهارده</div>
      <div class="value">${fmtEgpNumber(todaySpend)} ${EGP_UNIT}</div>
      <div class="hint">من أول اليوم بتوقيت القاهرة</div>
    </div>
    <div class="card stat">
      <div class="label">الحد اليومي</div>
      <div class="value">${cap > 0 ? `${fmtEgpNumber(cap)} ${EGP_UNIT}` : "بدون حد"}</div>
      ${
        cap > 0
          ? `<div class="bar"><i style="width:${capPct}%"></i></div><div class="hint">استخدمت ${fmtEgpNumber(todaySpend)} ج.م من ${fmtEgpNumber(cap)} ج.م (${capPct}%)</div>`
          : `<div class="hint">مفيش حد يومي على حسابك</div>`
      }
    </div>
  </div>

  ${pendingCard}
  ${lastCard}

  <div class="card">
    <div class="sec-title"><h2>باكدجات الشحن</h2><span class="small muted">اختار المبلغ وابعت الطلب</span></div>
    <div class="grid c4">${packageCards}</div>
    <p class="small muted" style="margin-top:14px">${
      pending
        ? "عندك طلب معلق — استنى قرار الإدارة قبل ما تبعت طلب جديد."
        : "مفيش دفع أونلاين. الطلب بيروح للإدارة، وبعد الموافقة الرصيد بيزيد بنفس المبلغ."
    }</p>
  </div>

  <div class="card">
    <div class="sec-title"><h2>آخر ١٠ عمليات</h2><a class="small" href="/usage">كل الاستخدام</a></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>الموديل</th><th class="num">التوكنز</th><th class="num">التكلفة (ج.م)</th><th>الحالة</th></tr></thead>
      <tbody>${chargeRows}</tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>إزاي الشحن بيشتغل</h2>
    <ol class="list-reset small muted" style="list-style:decimal;padding-inline-start:20px">
      <li>تختار باكدج وتضغط «اطلب شحن» — الطلب بيتسجل معلق ومش بيتخصم منك أي حاجة.</li>
      <li>الإدارة بتراجع الطلب من لوحة التحكم وتوافق أو ترفض.</li>
      <li>بعد الموافقة المبلغ بيتضاف لرصيدك، والطلب بيظهر هنا بحالته.</li>
    </ol>
  </div>`;
  return shell({ title: "الرصيد والشحن", user, active: "billing", body });
}

// ---------- الدعوات ----------

export function referralsPage({ user, invite = null, inviteLink = "", joinedCount = 0, lastJoined = null, flash = "" }) {
  const revoked = Boolean(invite && invite.revoked);
  const body = `
  ${flash}
  <div class="sec-title"><h1 style="margin:0">الدعوات</h1><span class="muted small">${escapeHtml(user.email)}</span></div>
  <p class="muted">شارك كودك، وكل واحد بيعمل حساب بيه بيتحسب هنا.</p>

  <div class="card">
    <div class="sec-title"><h2>كود الدعوة بتاعك</h2>${revoked ? '<span class="badge bad">الكود ملغي</span>' : '<span class="badge ok">شغال</span>'}</div>
    ${
      invite
        ? `<div class="keybox"><code>${escapeHtml(invite.code)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(
            invite.code
          )}">نسخ الكود</button></div>
      <div class="keybox" style="margin-top:10px"><code>${escapeHtml(inviteLink)}</code><button class="btn btn-sm copy" data-copy="${escapeHtml(
            inviteLink
          )}">نسخ الرابط</button></div>
      <p class="small muted" style="margin-top:10px">اللي بيفتح الرابط بيلاقي الكود متكتوب لوحده في صفحة التسجيل.</p>
      ${
        revoked
          ? '<p class="small" style="color:var(--warn)">الكود ده اتلغى، فمش هينفع حد يسجّل بيه. كلم الإدارة لو محتاج كود جديد.</p>'
          : ""
      }`
        : '<p class="small muted">مفيش كود دعوة على حسابك لسه. جرّب تحدّث الصفحة.</p>'
    }
  </div>

  <div class="grid c2" style="margin-top:18px">
    <div class="card stat"><div class="label">عدد اللي انضموا بكودك</div><div class="value">${joinedCount}</div><div class="hint">بيزيد أول ما حد يعمل حساب بالكود أو بالرابط</div></div>
    <div class="card stat"><div class="label">آخر واحد انضم</div><div class="value" style="font-size:19px">${
      lastJoined ? whenText(lastJoined) : "—"
    }</div><div class="hint">${lastJoined ? "بتوقيت القاهرة" : "لسه محدش سجّل بكودك"}</div></div>
  </div>`;
  return shell({ title: "الدعوات", user, active: "referrals", body });
}
