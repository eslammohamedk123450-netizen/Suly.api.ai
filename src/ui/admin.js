// لوحة التحكم — الموديلات وعائلاتها وأسعارها، المزوّدون ومفاتيحهم، المستخدمون، طلبات الشحن، السجل، والتسجيل.
import { SOLINA_AVATAR } from "./avatar.js";
import { adminShell } from "./layout.js";
import { escapeHtml } from "../lib/http.js";
import { fmtEgpAuto, fmtTokens, fmtWhen, fmtDay } from "../lib/money.js";
import { CAPABILITIES, isPriced, isRouted } from "../lib/models.js";
import { EGP_PER_USD } from "../config.js";

function capBoxes(model) {
  return CAPABILITIES.map(
    (c) => `<label style="display:inline-flex;align-items:center;gap:6px;margin:0 0 0 12px;font-size:12.5px">
      <input type="checkbox" name="caps" value="${c.key}" ${model.capabilities.includes(c.key) ? "checked" : ""} style="width:16px;height:16px"> ${c.label}
    </label>`
  ).join("");
}

function providerSelect(model, providers) {
  const opts = [`<option value="">— بدون مزوّد مخصص —</option>`]
    .concat(
      providers.map(
        (p) => `<option value="${escapeHtml(p.id)}" ${model.provider_id === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`
      )
    )
    .join("");
  return `<select name="provider_id">${opts}</select>`;
}

function discoveryBlock(provider, list) {
  const models = list && Array.isArray(list.models) ? list.models : [];
  const when = list ? `آخر جلب ${fmtWhen(list.fetched_at)}` : "لسه ما جبتناش القائمة";
  const status = list && list.status === "error" ? `<div class="flash err" style="margin:8px 0 0">${escapeHtml(list.error || "فشل الجلب.")}</div>` : "";
  const chips = models.length
    ? `<div style="max-height:170px;overflow:auto;margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">
         ${models.slice(0, 80).map((id) => `<span class="badge mono" style="font-size:11px">${escapeHtml(id)}</span>`).join("")}
         ${models.length > 80 ? `<span class="badge">+${models.length - 80}</span>` : ""}
       </div>`
    : "";
  return `<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px">
    <div class="sec-title" style="margin:0 0 6px;flex-wrap:wrap;gap:8px">
      <span style="font-weight:700">النماذج المتاحة عند المزوّد</span>
      <span class="small muted">${when}${models.length ? ` · ${models.length} موديل` : ""}</span>
    </div>
    <form method="post" action="/admin/providers/${escapeHtml(provider.id)}/discover">
      <button class="btn btn-sm ${models.length ? "" : "btn-primary"}" type="submit">${models.length ? "تحديث القائمة" : "اعرف النماذج المتاحة"}</button>
    </form>
    ${status}${chips}
  </div>`;
}

function upstreamField(m, providerModels = {}) {
  const list = m.provider_id ? providerModels[m.provider_id] : null;
  const models = list && Array.isArray(list.models) ? list.models : [];
  const manual = `<input name="upstream" value="${escapeHtml(m.upstream || "")}" dir="ltr" placeholder="مثال: gemini-3.5-flash-lite">`;
  if (!m.provider_id) {
    return `${manual}<p class="small muted" style="margin:6px 0 0">اختار مزوّد الأول عشان تظهر قائمة نماذجه.</p>`;
  }
  if (!models.length) {
    const state = list && list.status === "error" ? `آخر محاولة فشلت: ${escapeHtml(list.error || "")}` : "لسه ما جبتناش قائمة النماذج من المزوّد ده.";
    return `${manual}<p class="small muted" style="margin:6px 0 0">${state} اكتب الاسم يدوي، أو اضغط "اعرف النماذج المتاحة" في صفحة المزوّدين.</p>`;
  }
  const known = models.includes(m.upstream);
  const opts = models
    .map((id) => `<option value="${escapeHtml(id)}" ${m.upstream === id ? "selected" : ""}>${escapeHtml(id)}</option>`)
    .join("");
  return `<select name="upstream_pick" style="margin-bottom:6px">
      <option value="">— اختار موديل من قائمة المزوّد —</option>
      ${opts}
      <option value="__manual__" ${known ? "" : "selected"}>إدخال يدوي</option>
    </select>
    ${manual}
    <p class="small muted" style="margin:6px 0 0">القائمة من المزوّد نفسه، آخر جلب ${escapeHtml(fmtWhen(list.fetched_at))} · ${models.length} موديل.</p>`;
}

function targetsBlock(m, list, keys, providerModels, addKeyId, addModel) {
  const rows = list.length
    ? list
        .map((t, i) => `<tr>
      <td class="num">${i + 1}</td>
      <td><span class="badge">${escapeHtml(t.provider_name || t.provider_id)}</span><br><span class="small muted">${escapeHtml(t.key_label || "")} ${escapeHtml(t.key_hint || "")}</span></td>
      <td class="mono small" dir="ltr">${escapeHtml(t.upstream)}</td>
      <td>${Number(t.enabled) === 1 ? '<span class="badge ok">مفعّل</span>' : '<span class="badge bad">موقوف</span>'}</td>
      <td class="small ${t.last_error ? "" : "muted"}" style="max-width:230px">${t.last_error ? `<span style="color:#b42318">${escapeHtml(String(t.last_error).slice(0, 70))}</span>` : t.last_ok_at ? `رد آخر مرة ${escapeHtml(fmtWhen(t.last_ok_at))}` : "لسه ما اشتغلش"}</td>
      <td class="actions" style="white-space:nowrap">
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/up" style="display:inline"><button class="btn btn-sm" type="submit" title="فوق">↑</button></form>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/down" style="display:inline"><button class="btn btn-sm" type="submit" title="تحت">↓</button></form>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/toggle" style="display:inline"><button class="btn btn-sm" type="submit">${Number(t.enabled) === 1 ? "إيقاف" : "تفعيل"}</button></form>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/delete" style="display:inline"><button class="btn btn-sm" type="submit">حذف</button></form>
      </td>
    </tr>`)
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش نماذج مربوطة. الموديل ده مش هيشتغل لحد ما تضيف نموذج.</td></tr>`;

  const keyOpts = keys.length
    ? keys.map((k) => `<option value="${escapeHtml(k.id)}"${addKeyId === k.id ? " selected" : ""}>${escapeHtml(k.provider_name)} — ${escapeHtml(k.label)} (${escapeHtml(k.key_hint)})</option>`).join("")
    : `<option value="">مفيش مفاتيح — ضيف مزوّد ومفتاح الأول</option>`;

  let addList = "";
  if (addKeyId && addModel === m.name) {
    const k = keys.find((x) => x.id === addKeyId);
    const models = k ? providerModels[k.provider_id]?.models || [] : [];
    addList = models.length
      ? `<form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/add" style="margin-top:10px">
          <input type="hidden" name="key_id" value="${escapeHtml(addKeyId)}">
          <div style="max-height:230px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:9px;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:5px">
            ${models.map((id) => `<label style="display:flex;align-items:center;gap:7px;font-size:12px;margin:0"><input type="checkbox" name="upstream" value="${escapeHtml(id)}" style="width:15px;height:15px"><span class="mono">${escapeHtml(id)}</span></label>`).join("")}
          </div>
          <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" type="submit">أضف المحدد</button>
            <a class="btn btn-sm" href="/admin/models">إلغاء</a>
            <span class="small muted">${models.length} موديل عند المفتاح ده — علّم اللي عايزه.</span>
          </div>
        </form>`
      : `<p class="small muted" style="margin-top:8px">مفيش قائمة نماذج للمفتاح ده. اضغط «اعرف النماذج المتاحة» في صفحة المزوّدين الأول.</p>`;
  }

  return `<div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px">
    <div class="sec-title" style="margin:0 0 8px;flex-wrap:wrap;gap:8px">
      <span style="font-weight:700">نماذج هذا الموديل</span>
      <span class="small muted">الترتيب = الأولوية. أول نموذج مفعّل هو الأساسي، ولو فشل بنجرّب اللي بعده لوحده.</span>
    </div>
    <div style="overflow-x:auto"><table><thead><tr><th>#</th><th>المفتاح</th><th>الموديل عند المزوّد</th><th>الحالة</th><th>آخر نتيجة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <form method="get" action="/admin/models" style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">
      <input type="hidden" name="model" value="${escapeHtml(m.name)}">
      <select name="addkey" style="max-width:420px">${keyOpts}</select>
      <button class="btn btn-sm" type="submit">اعرض نماذج المفتاح</button>
      <span class="small muted">تختار مفتاح، تشوف موديلاته، تعلّم اللي عايزه، ويتضافوا بالترتيب.</span>
    </form>
    ${addList}
  </div>`;
}

function levelCard(m, providers, providerModels = {}, targets = [], keys = [], addKeyId = "", addModel = "") {
  const priced = isPriced(m);
  const routed = isRouted(m);
  return `<div class="modelcard" style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:12px;background:var(--panel)">
    <div class="sec-title" style="margin:0 0 10px;flex-wrap:wrap;gap:8px">
      <span class="mono" style="font-weight:700">${escapeHtml(m.name)}</span>
      <span class="badge ${m.enabled ? "ok" : "bad"}">${m.enabled ? "مفعّل" : "موقوف"}</span>
      ${priced ? `<span class="badge ok">${m.price_in_egp} / ${m.price_out_egp} ج.م</span>` : '<span class="badge warn">السعر غير محدد</span>'}
      ${targets.length ? `<span class="badge">${targets.filter((t) => Number(t.enabled) === 1).length} نموذج مفعّل</span>` : '<span class="badge warn">مفيش نماذج</span>'}
    </div>
    <form method="post" action="/admin/models/${escapeHtml(m.name)}">
      <div class="grid c2" style="gap:10px">
        <div><label>الاسم الظاهر</label><input name="label" value="${escapeHtml(m.label)}" maxlength="40"></div>
        <div><label>المستوى</label><input name="level" value="${escapeHtml(m.level || "")}" maxlength="10" dir="ltr"></div>
        <div><label>سعر الداخل — جنيه لكل مليون توكن</label>
          <input name="price_in_egp" dir="ltr" inputmode="decimal" value="${Number.isFinite(m.price_in_egp) ? m.price_in_egp : ""}" placeholder="غير محدد"></div>
        <div><label>سعر الخارج — جنيه لكل مليون توكن</label>
          <input name="price_out_egp" dir="ltr" inputmode="decimal" value="${Number.isFinite(m.price_out_egp) ? m.price_out_egp : ""}" placeholder="غير محدد"></div>
      </div>
      <label style="margin-top:12px">الوصف</label>
      <input name="description" value="${escapeHtml(m.description)}" maxlength="200">
      <div style="margin-top:12px"><label style="margin:0 0 6px">الإمكانيات</label><div>${capBoxes(m)}</div></div>
      <div style="display:flex;align-items:center;gap:14px;margin-top:12px;flex-wrap:wrap">
        <label style="display:flex;align-items:center;gap:8px;margin:0">
          <input type="checkbox" name="enabled" value="1" ${m.enabled ? "checked" : ""} style="width:18px;height:18px"> مفعّل للمستخدمين
        </label>
        <button class="btn btn-primary btn-sm" type="submit">حفظ</button>
        <span class="small muted">بدون سعر أو بدون نموذج مربوط، الطلب بيرجّع خطأ واضح بدل ما يحسب رقم غلط.</span>
      </div>
    </form>
    ${targetsBlock(m, targets, keys, providerModels, addKeyId, addModel)}
  </div>`;
}

export function adminPage({
  admin,
  assistant = null,
  targets = {},
  keys = [],
  addKey = "",
  addModel = "",
  families = [],
  models = [],
  providers = [],
  providerKeys = {},
  users = [],
  invites = [],
  topups = [],
  log = [],
  totals,
  flash = "",
  newInvite = null,
  open = false,
  section = "overview",
  mailer = null,
  backups = [],
  lastBackup = null,
  keepBackups = 30,
  series = [],
  target = null,
  targetRequests = [],
  targetKeys = 0,
  filterUser = "",
  filterModel = "",
  providerModels = {},
}) {
  const familyBlocks = families.length
    ? families
        .map((f) => {
          const levels = models.filter((m) => m.family === f.name);
          const cards = levels.length
            ? levels.map((m) => levelCard(m, providers, providerModels, targets[m.name] || [], keys, addKey, addModel)).join("")
            : `<p class="small muted">مفيش مستويات في العائلة دي لسه.</p>`;
          return `<div class="card" style="margin-bottom:14px">
            <div class="sec-title"><h2>${escapeHtml(f.label)}</h2><span class="mono small muted">${escapeHtml(f.name)}</span></div>
            <p class="small muted" style="margin-top:-4px">${escapeHtml(f.description || "")}</p>
            ${cards}
            <form method="post" action="/admin/models/new" class="row" style="margin-top:6px">
              <input type="hidden" name="family" value="${escapeHtml(f.name)}">
              <input name="level" placeholder="مستوى جديد — مثال 6" dir="ltr" style="max-width:150px" required>
              <input name="label" placeholder="الاسم الظاهر — مثال Suly Onyx 6">
              <input name="description" placeholder="وصف قصير">
              <button class="btn btn-sm" type="submit">أضف مستوى</button>
            </form>
          </div>`;
        })
        .join("")
    : `<p class="small muted">مفيش عائلات.</p>`;

  const providerBlocks = providers.length
    ? providers
        .map((p) => {
          const keys = providerKeys[p.id] || [];
          const rows = keys.length
            ? keys
                .map(
                  (k) => `<tr>
                  <td class="mono small">${escapeHtml(k.key_hint || "••••")}</td>
                  <td class="small">${escapeHtml(k.label || "—")}</td>
                  <td>${k.status === "active" ? '<span class="badge ok">فعّال</span>' : '<span class="badge bad">موقوف</span>'}</td>
                  <td class="mono small">${escapeHtml(fmtDay(k.created_at))}</td>
                  <td><div class="actions">
                    ${k.status === "active"
                      ? `<form method="post" action="/admin/providers/${escapeHtml(p.id)}/keys/${escapeHtml(k.id)}/disable"><button class="btn btn-sm" type="submit">إيقاف</button></form>`
                      : `<form method="post" action="/admin/providers/${escapeHtml(p.id)}/keys/${escapeHtml(k.id)}/activate"><button class="btn btn-sm btn-ok" type="submit">تفعيل</button></form>`}
                    <form method="post" action="/admin/providers/${escapeHtml(p.id)}/keys/${escapeHtml(k.id)}/delete" onsubmit="return confirm('حذف المفتاح نهائيًا؟')"><button class="btn btn-sm btn-danger" type="submit">حذف</button></form>
                  </div></td>
                </tr>`
                )
                .join("")
            : `<tr><td colspan="5" class="muted center">مفيش مفاتيح. أضف مفتاح عشان المزوّد يشتغل.</td></tr>`;
          return `<div class="modelcard" style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:12px;background:var(--panel)">
            <div class="sec-title" style="margin:0 0 8px"><span style="font-weight:700">${escapeHtml(p.name)}</span><span class="mono small muted">${escapeHtml(p.base_url)}</span></div>
            <div class="small muted" style="margin:0 0 6px">مفاتيح الـ API بتاعة المزوّد ده:</div>
            <table style="margin-bottom:10px"><thead><tr><th>المفتاح</th><th>الاسم</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${rows}</tbody></table>
            <form method="post" action="/admin/providers/${escapeHtml(p.id)}/keys" class="row">
              <input name="key" type="password" placeholder="مفتاح الـ API — الصقه هنا" dir="ltr" autocomplete="off" required>
              <input name="label" placeholder="اسم المفتاح — مثال أساسي">
              <button class="btn btn-primary btn-sm" type="submit">أضف مفتاح</button>
            </form>
            ${discoveryBlock(p, providerModels[p.id])}
          </div>`;
        })
        .join("")
    : `<p class="small muted">مفيش مزوّدين مضافين. زوّد المزوّد من الفورم اللي تحت: الاسم، الرابط، والمفتاح — وبعدها اربط الموديلات بيه من صفحة الموديلات.</p>`;

  const userRows = users.length
    ? users
        .map(
          (u) => `<tr>
          <td><a href="/admin/users/${escapeHtml(u.id)}" style="color:inherit"><div>${escapeHtml(u.name || "—")} ${u.role === "admin" ? '<span class="badge warn">أدمن</span>' : ""}</div><div class="small muted mono">${escapeHtml(u.email)}</div></a></td>
          <td>${u.status === "active" ? '<span class="badge ok">شغال</span>' : '<span class="badge bad">موقوف</span>'}</td>
          <td class="num">${fmtEgpAuto(u.balance_micros)}</td>
          <td class="num">${fmtEgpAuto(u.today_spend || 0)}</td>
          <td class="num">${u.daily_cap_micros > 0 ? fmtEgpAuto(u.daily_cap_micros) : "—"}</td>
          <td class="num">${u.request_count || 0} · ${fmtEgpAuto(u.total_spend || 0)}</td>
          <td>
            <div class="actions">
              <form class="inline-form" method="post" action="/admin/users/${escapeHtml(u.id)}/balance">
                <input name="amount" placeholder="١٠٠" dir="ltr" required>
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

  const pending = topups.filter((t) => t.status === "pending");
  const topupRows = topups.length
    ? topups
        .map(
          (t) => `<tr>
          <td class="mono small">${escapeHtml(t.id.slice(-6))}</td>
          <td class="small mono">${escapeHtml(t.email || t.user_id)}</td>
          <td class="num">${Number(t.amount_egp || 0).toFixed(2)} ج.م</td>
          <td class="mono small">${escapeHtml(fmtWhen(t.created_at))}</td>
          <td>${t.status === "pending" ? '<span class="badge warn">منتظر</span>' : t.status === "approved" ? '<span class="badge ok">تمت الموافقة</span>' : '<span class="badge bad">مرفوض</span>'}</td>
          <td>${t.status === "pending"
            ? `<div class="actions">
                 <form method="post" action="/admin/topups/${escapeHtml(t.id)}/approve"><button class="btn btn-sm btn-ok" type="submit">موافقة وإضافة</button></form>
                 <form method="post" action="/admin/topups/${escapeHtml(t.id)}/reject"><button class="btn btn-sm btn-danger" type="submit">رفض</button></form>
               </div>`
            : '<span class="muted small">—</span>'}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش طلبات شحن لسه.</td></tr>`;

  // المحوّل اللي رد فعليًا + أي محاولات فشلت قبله (fallback)
  const logTarget = (r) => {
    let failed = [];
    try { failed = JSON.parse(r.attempts || "[]"); } catch { failed = []; }
    const answered = r.target_label ? `<span class="mono" dir="ltr">${escapeHtml(r.target_label)}</span>` : '<span class="muted">—</span>';
    const fb = failed.length ? `<br><span class="badge warn">جرّب ${failed.length} قبله: ${escapeHtml(failed.map((f) => f.label).join("، "))}</span>` : "";
    return answered + fb;
  };

  const logRows = log.length
    ? log
        .map(
          (r) => `<tr>
          <td class="mono small">${escapeHtml(fmtWhen(r.created_at))}</td>
          <td class="small mono">${escapeHtml(r.email || r.user_id)}</td>
          <td><span class="badge">${escapeHtml(r.model)}</span></td>
          <td class="small" style="max-width:250px">${logTarget(r)}</td>
          <td class="num hide-sm">${fmtTokens(r.prompt_tokens)}</td>
          <td class="num hide-sm">${fmtTokens(r.completion_tokens)}</td>
          <td class="num">${fmtEgpAuto(r.cost_micros)}</td>
          <td class="hide-sm">${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted center">مفيش طلبات لسه.</td></tr>`;

  const inviteRows = invites.length
    ? invites
        .map(
          (i) => `<tr>
          <td class="mono">${escapeHtml(i.code)}</td>
          <td class="small muted">${escapeHtml(i.note || "—")}</td>
          <td class="num">${i.used_count}/${i.max_uses}</td>
          <td>${i.revoked ? '<span class="badge bad">ملغي</span>' : i.used_count >= i.max_uses ? '<span class="badge warn">مستخدم</span>' : '<span class="badge ok">متاح</span>'}</td>
          <td class="mono small">${escapeHtml(fmtDay(i.created_at))}</td>
          <td>${i.revoked ? "" : `<form method="post" action="/admin/invites/${escapeHtml(i.code)}/revoke"><button class="btn btn-sm btn-danger" type="submit">إلغاء</button></form>`}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted center">مفيش أكواد دعوة.</td></tr>`;


  const modelsCard = `<div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>الموديلات والمستويات</h2><span class="small muted">الأسعار بالجنيه المصري لكل مليون توكن</span></div>
    ${familyBlocks}
    <form method="post" action="/admin/families" class="row" style="margin-top:6px">
      <input name="name" placeholder="اسم العائلة بالإنجليزي — مثال nova" dir="ltr" style="max-width:220px" required>
      <input name="label" placeholder="الاسم الظاهر — مثال Suly Nova">
      <input name="description" placeholder="وصف العائلة">
      <button class="btn btn-sm btn-primary" type="submit">أضف عائلة</button>
    </form>
  </div>`;

  const providersCard = `<div class="card">
    <div class="sec-title"><h2>المزوّدون والمفاتيح</h2><span class="small muted">المفاتيح متشفّرة ومش بتظهر تاني بعد الحفظ</span></div>
    ${providerBlocks}
    <form method="post" action="/admin/providers" style="margin-top:6px">
      <div class="row">
        <input name="name" placeholder="اسم المزوّد — مثال Google" required>
        <input name="base_url" placeholder="https://api.example.com/v1" dir="ltr" required>
      </div>
      <div class="row" style="margin-top:8px">
        <input name="key" type="password" placeholder="مفتاح الـ API بتاع المزوّد" dir="ltr" autocomplete="off">
        <input name="key_label" placeholder="اسم المفتاح — مثال أساسي" style="max-width:200px">
        <button class="btn btn-sm btn-primary" type="submit">أضف مزوّد</button>
      </div>
      <p class="small muted" style="margin:8px 0 0">المفتاح اختياري هنا — لو سيبته فاضي، ضيفه بعد كده من كارت المزوّد. بيتشفّر قبل الحفظ ومش بيظهر تاني، بس أول ٤ وآخر ٤ حروف.</p>
    </form>
  </div>`;

  const topupsCard = `<div class="card">
    <div class="sec-title"><h2>طلبات الشحن</h2><span class="small muted">${pending.length} منتظر</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>رقم</th><th>المستخدم</th><th class="num">المبلغ</th><th>الوقت</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${topupRows}</tbody>
    </table></div>
  </div>`;

  const usersCard = `<div class="card">
    <div class="sec-title"><h2>المستخدمون</h2><span class="small muted">الرصيد بالجنيه المصري — الحد اليومي ٠ = بدون حد</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>المستخدم</th><th>الحالة</th><th class="num">الرصيد</th><th class="num">النهارده</th><th class="num">الحد اليومي</th><th class="num">طلبات · إجمالي</th><th></th></tr></thead>
      <tbody>${userRows}</tbody>
    </table></div>
  </div>`;

  const logCard = `<div class="card">
    <div class="sec-title"><h2>سجل الطلبات</h2><span class="small muted">آخر ٦٠ طلب على البوابة</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>المستخدم</th><th>الموديل</th><th>المحوّل اللي رد</th><th class="num hide-sm">داخلة</th><th class="num hide-sm">خارجة</th><th class="num">التكلفة</th><th class="hide-sm">الحالة</th></tr></thead>
      <tbody>${logRows}</tbody>
    </table></div>
  </div>`;

  const signupCard = `<div class="card">
    <div class="sec-title"><h2>التسجيل</h2><span class="badge ${open ? "ok" : ""}">${open ? "مفتوح للكل" : "بكود دعوة بس"}</span></div>
    <p class="small muted">${open ? "أي حد يقدر يعمل حساب من غير كود." : "كل مستخدم عنده كود دعوة شخصي بيقدر يشاركه."}</p>
    <form method="post" action="/admin/signup-mode">
      <input type="hidden" name="open" value="${open ? "0" : "1"}">
      <button class="btn ${open ? "" : "btn-primary"}" type="submit">${open ? "رجّعه بكود دعوة بس" : "افتح التسجيل للكل"}</button>
    </form>
  </div>`;

  const invitesCard = `<div class="card">
    <div class="sec-title"><h2>أكواد الدعوة</h2></div>
    <form method="post" action="/admin/invites" class="row" style="margin-bottom:14px">
      <input name="note" placeholder="ملاحظة (اختياري)">
      <input name="max_uses" placeholder="عدد الاستخدامات" value="1" dir="ltr" style="text-align:left;max-width:160px">
      <button class="btn btn-primary" type="submit">توليد كود</button>
    </form>
    <div style="overflow-x:auto"><table><thead><tr><th>الكود</th><th>ملاحظة</th><th class="num">الاستخدام</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${inviteRows}</tbody></table></div>
  </div>`;

  const schemaCard = `<div class="card">
    <div class="sec-title"><h2>قاعدة البيانات</h2><span class="small muted">تحديث الهيكل والبيانات الأولية</span></div>
    <p class="small muted">لو ظهرت رسالة إن جدول ناقص، اضغط الزرار ده مرة واحدة.</p>
    <form method="post" action="/admin/schema"><button class="btn btn-sm" type="submit">تحديث قاعدة البيانات</button></form>
  </div>`;

  const statsGrid = `<div class="grid c4">
    <div class="card stat"><div class="label">المستخدمين</div><div class="value">${totals.users}</div></div>
    <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${totals.requests}</div></div>
    <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(totals.spend)}</div></div>
    <div class="card stat"><div class="label">إجمالي الأرصدة</div><div class="value">${fmtEgpAuto(totals.balances)}</div><div class="hint">المتبقي عند المستخدمين</div></div>
  </div>`;

  const chartMax = Math.max(1, ...series.map((d) => d.requests || 0));
  const chartCard = `<div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>الطلبات — آخر ٧ أيام</h2><span class="small muted">عدد الطلبات اليومية</span></div>
    <div class="chart">${series
      .map(
        (d) => `<div class="col"><div class="fill" style="height:${Math.max(4, Math.round(((d.requests || 0) / chartMax) * 100))}%"></div><span class="small muted">${escapeHtml(d.label)}</span></div>`
      )
      .join("")}</div>
  </div>`;

  const usageFilters = `<form method="get" action="/admin/usage" class="row" style="margin-bottom:12px">
    <input name="user" value="${escapeHtml(filterUser)}" placeholder="فلترة بالمستخدم — إيميل">
    <input name="model" value="${escapeHtml(filterModel)}" placeholder="فلترة بالموديل — مثال suly-onyx-4" dir="ltr">
    <button class="btn btn-sm btn-primary" type="submit">اعرض</button>
    ${filterUser || filterModel ? '<a class="btn btn-sm" href="/admin/usage">مسح</a>' : ""}
  </form>`;

  const targetCard = target
    ? `<div class="card" style="margin-bottom:14px">
        <div class="sec-title"><h2>${escapeHtml(target.email)}</h2><span class="badge ${target.status === "active" ? "ok" : "bad"}">${target.status === "active" ? "شغال" : "موقوف"}</span></div>
        <div class="grid c4">
          <div class="card stat"><div class="label">الرصيد</div><div class="value">${fmtEgpAuto(target.balance_micros)}</div></div>
          <div class="card stat"><div class="label">استهلاك النهارده</div><div class="value">${fmtEgpAuto(target.today_spend || 0)}</div></div>
          <div class="card stat"><div class="label">الحد اليومي</div><div class="value">${target.daily_cap_micros > 0 ? fmtEgpAuto(target.daily_cap_micros) : "بدون"}</div></div>
          <div class="card stat"><div class="label">الطلبات</div><div class="value">${target.request_count || 0}</div><div class="hint">${fmtEgpAuto(target.total_spend || 0)} إجمالي</div></div>
        </div>
        <p class="small muted">${escapeHtml(target.name || "—")} · ${escapeHtml(target.email)} · ${targetKeys} مفتاح · اتسجل ${escapeHtml(fmtDay(target.created_at))}</p>
        <div class="actions" style="gap:10px;flex-wrap:wrap">
          <form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/balance">
            <input name="amount" placeholder="١٠٠" dir="ltr" required><button class="btn-ok" type="submit">إضافة رصيد</button>
          </form>
          <form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/cap">
            <input name="cap" placeholder="0" dir="ltr"><button type="submit">تغيير الحد</button>
          </form>
          ${target.role === "admin" ? "" : `<form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/status">
            <input type="hidden" name="status" value="${target.status === "active" ? "disabled" : "active"}">
            <button class="${target.status === "active" ? "btn-danger" : "btn-ok"}" type="submit">${target.status === "active" ? "إيقاف" : "تشغيل"}</button>
          </form>`}
        </div>
      </div>
      <div class="card">
        <div class="sec-title"><h2>آخر طلباته</h2></div>
        <div style="overflow-x:auto"><table><thead><tr><th>الوقت</th><th>الموديل</th><th class="num">داخلة</th><th class="num">خارجة</th><th class="num">التكلفة</th><th>الحالة</th></tr></thead>
        <tbody>${targetRequests.length
          ? targetRequests
              .map(
                (r) => `<tr><td class="mono small">${escapeHtml(fmtWhen(r.created_at))}</td><td><span class="badge">${escapeHtml(r.model)}</span></td><td class="num">${fmtTokens(r.prompt_tokens)}</td><td class="num">${fmtTokens(r.completion_tokens)}</td><td class="num">${fmtEgpAuto(r.cost_micros)}</td><td>${r.status < 400 ? '<span class="badge ok">تم</span>' : `<span class="badge bad">${r.status}</span>`}</td></tr>`
              )
              .join("")
          : '<tr><td colspan="6" class="muted center">مفيش طلبات.</td></tr>'}</tbody></table></div>
      </div>`
    : "";

  const kb = (n) => `${Math.max(1, Math.round((Number(n) || 0) / 1024))} ك.ب`;
  const backupsCard = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>النسخ الاحتياطية</h2><span class="small muted">${backups.length}/${keepBackups} — الأقدم بيتحذف لوحده</span></div>
    <p class="small">نسخة كاملة من كل الجداول كل يوم الساعة ٣ الفجر بتوقيت القاهرة، وآخر ${keepBackups} نسخة بس بتتحفظ.
      ${lastBackup ? `آخر نسخة: <b>${escapeHtml(fmtWhen(lastBackup.created_at))}</b> (${kb(lastBackup.bytes)}).` : "لسه مفيش نسخة اتعملت."}</p>
    <p class="small" style="color:#8a5a00">النسخ دي جوه نفس قاعدة البيانات، فبتحمي من غلطة حذف أو تعديل، مش من ضياع القاعدة نفسها. نزّل نسخة على جهازك كل فترة.</p>
    <form method="post" action="/admin/backups/create" style="margin:12px 0 16px">
      <button class="btn btn-primary" type="submit">اعمل نسخة دلوقتي</button>
    </form>
    <div style="overflow-x:auto"><table><thead><tr><th>الوقت</th><th>الحجم</th><th>السبب</th><th></th></tr></thead><tbody>${
      backups.length
        ? backups
            .map(
              (b) => `<tr><td class="mono small">${escapeHtml(fmtWhen(b.created_at))}</td><td class="num">${kb(b.bytes)}</td><td><span class="badge">${b.reason === "manual" ? "يدوي" : "تلقائي"}</span></td><td class="actions"><a class="btn btn-sm" href="/admin/backups/${encodeURIComponent(b.id)}">تنزيل</a></td></tr>`
            )
            .join("")
        : '<tr><td colspan="4" class="muted center">مفيش نسخ لسه.</td></tr>'
    }</tbody></table></div>
  </div>`;

  const mailerCard = mailer
    ? `<div class="card" style="margin-bottom:14px">
        <div class="sec-title"><h2>البريد</h2><span class="badge ${mailer.ready ? "ok" : "bad"}">${mailer.ready ? "متوصل" : "مش متوصل"}</span></div>
        <p class="small">المزوّد: <span class="mono">${escapeHtml(mailer.provider === "resend" ? "Resend" : mailer.provider === "brevo" ? "Brevo" : "—")}</span> · المرسل: <span class="mono">${escapeHtml(mailer.from)}</span> · الاسم: <span class="mono">${escapeHtml(mailer.fromName)}</span></p>
        ${
          mailer.ready
            ? '<p class="small">أكواد التأكيد والاستعادة بتتبعت من البريد ده.</p>'
            : '<p class="small" style="color:#b42318">مفيش <span class="mono">RESEND_API_KEY</span> على السيرفر. الأكواد بتتكتب في اللوج بس ومش بتوصل للمستخدمين، فمحدش يقدر يأكد بريده أو يستعيد كلمة السر.</p>'
        }
      </div>`
    : "";

  const rateCard = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>سعر الدولار الداخلي</h2><span class="small muted">الأسعار والمحاسبة الداخلية بالدولار المصغّر</span></div>
    <p class="small">كل الأسعار اللي بتشوفها بالجنيه. التحويل الداخلي بسعر ثابت <span class="mono">1$ = ${EGP_PER_USD} ج.م</span>، متغيّر من <span class="mono">src/config.js</span> ومش بيتعدل من الشاشة عشان الأرقام متتغيّرش تحت المستخدمين.</p>
  </div>`;

  const assistantCard = assistant
    ? `<div class="card" style="margin-bottom:14px">
        <div class="sec-title" style="display:flex;align-items:center;gap:10px"><img class="help-ava" src="${SOLINA_AVATAR}" alt=""><h2>سولينا — مساعدة المنصة</h2><span class="small muted">الموديل اللي بيرد على أسئلة الزوار والمستخدمين</span></div>
        <p class="small">سولينا بتشتغل بمفتاح أحد المزوّدين، وبيختار أرخص موديل قادر من قائمة النماذج اللي اتجابت من المزوّد. تقدر تثبّت موديل معيّن من هنا.</p>
        <p class="small">الشغّال دلوقتي: <span class="mono">${escapeHtml(assistant.auto || "مفيش مزوّد جاهز")}</span>${assistant.current ? ' <span class="badge">محدد يدويًا</span>' : ' <span class="badge">تلقائي</span>'}</p>
        <form method="post" action="/admin/settings/assistant" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <select name="assistant_model" style="max-width:440px">
            <option value="">تلقائي (الأرخص القادر)</option>
            ${assistant.options.map((o) => `<option value="${escapeHtml(o.value)}"${o.value === assistant.current ? " selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
          </select>
          <button class="btn btn-primary" type="submit">حفظ</button>
        </form>
      </div>`
    : "";

  const H = (t, note = "") => `<div class="sec-title"><h1 style="margin:0">${t}</h1><span class="muted small">${note}</span></div>`;

  const PAGES = {
    overview: `${H("نظرة عامة", escapeHtml(admin.email))}${statsGrid}${chartCard}`,
    users: `${H("المستخدمون", "الرصيد بالجنيه — الحد اليومي ٠ = بدون حد")}${usersCard}`,
    user: `${H("المستخدم", escapeHtml(target ? target.email : ""))}${targetCard}`,
    models: `${H("الموديلات", "الأسعار بالجنيه المصري لكل مليون توكن")}${modelsCard}`,
    providers: `${H("المزوّدون", "المفاتيح متشفّرة ومش بتظهر تاني بعد الحفظ")}${providersCard}`,
    topups: `${H("طلبات الشحن", `${pending.length} منتظر`)}${topupsCard}`,
    usage: `${H("الاستخدامات", "آخر ٦٠ طلب")}${usageFilters}<div class="card">${logCard.replace(/^<div class="card"[^>]*>/, "").replace(/<\/div>$/, "")}</div>`,
    codes: `${H("الأكواد", "")}${signupCard}${invitesCard}`,
    settings: `${H("الإعدادات", "")}${mailerCard}${rateCard}${assistantCard}${schemaCard}`,
    backups: `${H("النسخ الاحتياطية", "نسخة يومية من كل الجداول")}${backupsCard}`,
  };

  const mailerWarn = mailer && !mailer.ready
    ? `<div class="flash err">البريد مش متوصل: مفيش <span class="mono">RESEND_API_KEY</span> على السيرفر، فأكواد تأكيد البريد والاستعادة مش بتتبعت.</div>`
    : "";
  const body = `${mailerWarn}${flash}${newInvite ? `<div class="flash ok">كود دعوة جديد: <span class="mono" style="font-size:16px">${escapeHtml(newInvite)}</span></div>` : ""}${PAGES[section] || PAGES.overview}`;
  return adminShell({ title: "لوحة التحكم", admin, active: section === "user" ? "users" : section, body });
}

