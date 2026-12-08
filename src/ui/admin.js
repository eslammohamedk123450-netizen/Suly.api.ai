// لوحة التحكم — الموديلات وعائلاتها وأسعارها، المزوّدون ومفاتيحهم، المستخدمون، طلبات الشحن، السجل، والتسجيل.
import { maskKey } from "../lib/keys.js";
import { SOLINA_AVATAR } from "./avatar.js";
import { adminShell } from "./layout.js";
import { FAMILY_ICON } from "./pages.js";
import { methodLabel } from "../lib/topups.js";
import { escapeHtml } from "../lib/http.js";
import { fmtEgpAuto, fmtTokens, fmtWhen, fmtWhenSeconds, fmtDay } from "../lib/money.js";
import { CAPABILITIES, isPriced, isRouted, isFreeNow, freeUntilLabel, targetAboveSalePrice, targetSellPrices, targetMargin } from "../lib/models.js";
import { egpRate, DEFAULT_EGP_PER_USD } from "../lib/money.js";



// ستايل لوحة التحكم بس: صفوف مدمجة، تابات تعديل الموديل، وفلتر. مش بيتحمّل في أي صفحة للمستخدم.
const ADMIN_CSS = `<style>
.rejbox{display:inline-block}
.rejbox>summary{list-style:none;cursor:pointer;display:inline-block}
.rejbox>summary::-webkit-details-marker{display:none}
.rejbox>summary::marker{content:""}
.rejform{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;min-width:210px}
.rejform input{min-width:170px;height:32px;font-size:13.5px}
.mfilters{display:grid;grid-template-columns:minmax(0,1fr) 150px 150px;gap:8px;margin:12px 0 4px}
.mfilters input,.mfilters select{height:36px;font-size:13.5px}
.mlist{display:flex;flex-direction:column;gap:6px;margin-top:10px}
.mrow{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.mrow[open]{border-color:var(--accent-line)}
.mrow>summary{display:grid;align-items:center;gap:8px;padding:6px 10px;cursor:pointer;list-style:none;
  grid-template-columns:24px minmax(0,1fr) auto auto auto auto;
  grid-template-areas:"ico name lvl price state acts"}
.mrow>summary::-webkit-details-marker{display:none}
.mrow>summary::marker{content:""}
.mrow .c-ico{grid-area:ico}.mrow .c-name{grid-area:name}.mrow .c-lvl{grid-area:lvl}
.mrow .c-price{grid-area:price}.mrow .c-state{grid-area:state}.mrow .c-acts{grid-area:acts}
.mrow .mico24{width:24px;height:24px;flex:0 0 24px;border-radius:7px;display:grid;place-items:center;
  background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent)}
.mrow .mico24 svg{width:14px;height:14px;max-width:14px;max-height:14px}
.mrow .mname{display:flex;flex-direction:column;gap:1px;min-width:0}
.mrow .mname b{font-size:13.5px;color:var(--text);line-height:1.25;font-weight:700}
.mrow .mname i{font-style:normal;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;
  color:var(--muted);direction:ltr;unicode-bidi:isolate;overflow-wrap:anywhere}
.mrow .mprice2{font-size:12.5px;font-weight:700;color:var(--text);direction:ltr;unicode-bidi:isolate;white-space:nowrap}
.mrow .mprice2.na{color:var(--warn);direction:rtl;font-weight:600;font-size:12.5px}
.mrow .macts{display:flex;align-items:center;gap:6px;justify-self:end;flex-wrap:wrap}
.mrow .mact{height:26px;width:26px;padding:0;border-radius:7px;border:1px solid var(--line2);background:var(--bg2);
  color:var(--muted);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;display:inline-flex;
  align-items:center;justify-content:center;white-space:nowrap}
.mrow .mact svg{width:14px;height:14px;max-width:14px;max-height:14px}
.mrow .mact:hover{color:var(--accent);border-color:var(--accent-line);background:var(--accent-soft)}
.mrow .mact.primary{background:var(--accent);border-color:var(--accent);color:#fff}
.mrow .mact.primary:hover{filter:brightness(1.06);color:#fff}
.mrow .mbody{padding:12px;border-top:1px solid var(--line);background:var(--panel2)}
.mrow .mbody .modelcard{border:none;background:transparent;padding:0;margin:0}
.lvl{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap;border:1px solid transparent}
.lvl.l0{background:rgba(14,124,107,.10);border-color:rgba(14,124,107,.22);color:#0B6B5C}
.lvl.l1{background:rgba(77,107,254,.10);border-color:rgba(77,107,254,.22);color:#2F49CF}
.lvl.l2{background:rgba(180,120,20,.12);border-color:rgba(180,120,20,.24);color:#8A5B0E}
.lvl.l3{background:rgba(150,70,190,.10);border-color:rgba(150,70,190,.22);color:#7A3AA0}
.lvl.l4{background:rgba(200,60,90,.10);border-color:rgba(200,60,90,.22);color:#A8304A}
.lvl.l5{background:rgba(30,140,190,.10);border-color:rgba(30,140,190,.22);color:#166F97}
.famcard{border:1px solid var(--line);border-radius:14px;background:var(--panel);margin-bottom:10px;overflow:hidden}
.famcard>summary{display:flex;align-items:center;gap:10px;padding:11px 13px;cursor:pointer;list-style:none}
.famcard>summary::-webkit-details-marker{display:none}
.famcard>summary::marker{content:""}
.famcard>summary .fchev{margin-inline-start:auto;color:var(--muted);transition:transform .15s ease;display:inline-flex}
.famcard[open]>summary .fchev{transform:rotate(180deg)}
.famcard>summary b{font-size:14px;color:var(--text)}
.famcard>summary .fcount{font-size:12px;color:var(--muted)}
.famcard .fbody{padding:0 13px 12px}
.mtabs{background:var(--panel);border-radius:12px}
.mtabbar{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:0 0 8px;margin-bottom:12px}
.mtab{border:1px solid transparent;background:transparent;color:var(--muted);border-radius:9px;padding:6px 12px;
  font:inherit;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.mtab:hover{background:var(--panel2);color:var(--text)}
.mtab.on{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent)}
.mtabnum{font-size:10px;padding:1px 6px;border-radius:999px;background:var(--bg2);border:1px solid var(--line2);color:var(--muted)}
.mpane{display:none}
.mpane.on{display:block}
.capwrap{display:flex;flex-wrap:wrap;gap:8px}
.msticky{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;
  padding:10px 0 2px;margin-top:12px;background:var(--panel2);z-index:3}
.addsearch{width:100%;height:34px;margin-bottom:8px}
.addrows{max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:10px;background:var(--bg2)}
.addrow{display:flex;align-items:center;gap:9px;padding:6px 10px;font-size:12px;margin:0;cursor:pointer;
  border-bottom:1px solid var(--line)}
.addrow:last-child{border-bottom:none}
.addrow:hover{background:var(--panel2)}
.addrow input{width:15px;height:15px;flex:0 0 15px;margin:0}
.addrow .mono{font-size:12.5px;color:var(--text);overflow-wrap:anywhere}
@media(max-width:820px){
  .mfilters{grid-template-columns:1fr 1fr}
  .mfilters input{grid-column:1/-1}
  .mrow>summary{grid-template-columns:24px minmax(0,1fr) auto;row-gap:6px;column-gap:8px;
    grid-template-areas:"ico name lvl" "state price acts"}
  .mrow .c-price{justify-self:start;font-size:12px}
  .mrow .macts{justify-self:end}
  .mtab{padding:5px 9px;font-size:12.5px}
  .mtabbar{gap:4px}
  .msticky{padding:8px 0 0}
}
/* الموبايل: مساحة تحت عشان أيقونة سولينا ما تغطيش آخر زرار. */
@media(max-width:640px){ body{padding-bottom:92px} }
/* قائمة المستخدمين: عرض مرتب على الديسكتوب، وكارت مقروء لكل حساب على الموبايل. القراءة بس — التعديل من صفحة الحساب. */
.usearch{display:flex;gap:8px;align-items:center;margin:0 0 14px}
.usearch input{flex:1 1 auto;min-width:0;height:40px;font-size:13.5px;border-radius:11px;padding:0 14px 0 34px;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23788098' stroke-width='2' stroke-linecap='round'><circle cx='11' cy='11' r='7'/><path d='M20 20l-3.2-3.2'/></svg>");
  background-repeat:no-repeat;background-position:12px center;background-size:16px}
.uhead{display:grid;grid-template-columns:minmax(180px,1.6fr) 84px 110px 110px 140px 18px;gap:10px;
  padding:0 14px 8px;font-size:11.5px;color:var(--muted);font-weight:700;align-items:end}
.uhead .num{text-align:right}
a.urow{display:grid;grid-template-columns:minmax(180px,1.6fr) 84px 110px 110px 140px 18px;gap:10px;align-items:center;
  border:1px solid var(--line);border-radius:14px;background:var(--panel);padding:12px 14px;margin-bottom:9px;
  color:inherit;text-decoration:none;transition:border-color .12s ease,box-shadow .12s ease}
a.urow:hover{border-color:var(--accent-line);box-shadow:0 10px 24px -18px rgba(12,18,32,.55)}
.uid{display:flex;gap:10px;align-items:center;min-width:0}
.uav{width:34px;height:34px;flex:0 0 34px;border-radius:50%;display:grid;place-items:center;
  background:var(--accent-soft);color:var(--accent);font-weight:800;font-size:14px}
.uinfo{min-width:0;display:flex;flex-direction:column;gap:2px}
.uname{font-weight:700;font-size:14px;overflow-wrap:anywhere}
.uinfo .small{font-size:11px}
.utype,.ust{display:flex;flex-direction:row;flex-wrap:wrap;gap:4px;align-items:center;font-size:11px}
.badge.owner{background:linear-gradient(180deg,#fff4d6,#ffe9b3);color:#8a6100;border-color:#f0cf7a;font-weight:800}
.badge.vok{background:#e9f7ef;color:#17663a;border-color:#bfe3cd;font-weight:700}
.utype .badge,.ust .badge{font-size:10.5px;padding:1px 7px}
.ust .small{font-size:10.5px}
.unum{display:flex;flex-direction:column;gap:2px;text-align:right}
.unum .ul{display:none;font-size:10.5px;color:var(--muted)}
.unum .uv{font-size:13px;font-weight:700;overflow-wrap:anywhere}
.uchev{color:var(--muted);font-size:18px;text-align:center;transform:scaleX(-1)}
@media(max-width:820px){
  .uhead{display:none}
  a.urow{grid-template-columns:1fr 1fr;gap:8px;padding:12px}
  .uid{grid-column:1/-1}
  .utype{grid-column:1;align-items:flex-start}
  .ust{grid-column:2;align-items:flex-start}
  .unum{align-items:flex-start;background:var(--bg2);border-radius:10px;padding:7px 9px}
  .unum .ul{display:block}
  .uchev{display:none}
}
/* تبويب «المحذوفة» وكارت الحساب المحذوف مع زرار الاسترجاع. */
.utabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}
.utab{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);
  color:var(--text);border-radius:11px;padding:8px 13px;font-size:13px;font-weight:700;text-decoration:none}
.utab b{font-size:11.5px;font-weight:800;color:var(--muted)}
.utab.on{background:var(--accent);border-color:var(--accent);color:#fff}
.utab.on b{color:rgba(255,255,255,.85)}
.drow{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;
  border:1px solid var(--line);border-radius:14px;background:var(--panel);padding:12px;margin-bottom:9px}
.dlink{display:flex;gap:10px;align-items:center;min-width:0;flex:1 1 200px;color:inherit;text-decoration:none}
.dmeta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}
.drow form{margin:0}
.drow button{min-height:38px;padding:0 16px}
@media(max-width:640px){.drow{align-items:stretch}.drow form,.drow button{width:100%}}
/* صفحة سجل المستخدم على الموبايل: الأرقام في شبكة ٢×٢ بمقاس متوسط. */
@media(max-width:640px){
  .grid.c4{grid-template-columns:1fr 1fr;gap:8px}
  .grid.c4 .stat{padding:10px}
  .grid.c4 .stat .label{font-size:10.5px}
  .grid.c4 .stat .value{font-size:15px}
  .grid.c4 .stat .hint{font-size:10.5px}
}
</style>`;

const IC = {
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M8 5.5l11 6.5-11 6.5z"/></svg>',
  power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 3.5v8"/><path d="M6.5 7.2a7.5 7.5 0 1 0 11 0"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 5.5l4 4"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
};

function capBoxes(model) {
  return CAPABILITIES.map(
    (c) => `<label style="display:inline-flex;align-items:center;gap:6px;margin:0 0 0 12px;font-size:13.5px">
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
         ${models.slice(0, 80).map((id) => `<span class="badge mono" style="font-size:12px">${escapeHtml(id)}</span>`).join("")}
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

// تكلفة المزوّد لكل نموذج مربوط: داخلية للأدمن بس. مش سعر بيع ومش بتظهر في أي صفحة عامة.
function costCell(m, t, c) {
  const val = (k) => (c && c[k] !== null && c[k] !== undefined ? String(c[k]) : "");
  const cur = (c && c.currency) || "EGP";
  return `<form method="post" action="/admin/models/${encodeURIComponent(m.name)}/costs" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">
      <input type="hidden" name="provider_id" value="${escapeHtml(t.provider_id)}">
      <input type="hidden" name="upstream" value="${escapeHtml(t.upstream)}">
      <input name="in_price" value="${escapeHtml(val("in_price"))}" placeholder="داخل" inputmode="decimal" style="width:62px" title="تكلفة الداخل لكل مليون توكن">
      <input name="out_price" value="${escapeHtml(val("out_price"))}" placeholder="خارج" inputmode="decimal" style="width:62px" title="تكلفة الخارج لكل مليون توكن">
      <select name="currency" style="width:66px"><option value="EGP"${cur === "EGP" ? " selected" : ""}>EGP</option><option value="USD"${cur === "USD" ? " selected" : ""}>USD</option></select>
      <button class="btn btn-sm" type="submit">حفظ</button>
      ${c ? "" : '<span class="small" style="color:#b42318">غير مسجّلة — بتتحسب صفر</span>'}
      ${targetAboveSalePrice(m, c, t) ? '<span class="badge bad" title="تكلفة المزوّد أعلى من سعر البيع — الطلبات دي بتخرج بخسارة، والراوتر بيتخطاها لو فيه بديل">أغلى من سعر البيع</span>' : ""}
    </form>`;
}

// سعر بيع النموذج ده للعميل (جنيه لكل مليون توكن) + الهامش اللي بيطلع منه.
function sellCell(m, t, c) {
  const stored = (v) => (v === null || v === undefined || v === "" ? "" : String(Number(v)));
  const eff = targetSellPrices(m, t);
  const ph = (v) => (v === null ? "غير محدد" : String(Number(v)));
  return `<form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/price" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">
      <input name="sell_in_egp" value="${escapeHtml(stored(t.sell_in_egp))}" placeholder="${escapeHtml(ph(eff.in))}" inputmode="decimal" style="width:62px" title="سعر بيع الداخل لكل مليون توكن — جنيه">
      <input name="sell_out_egp" value="${escapeHtml(stored(t.sell_out_egp))}" placeholder="${escapeHtml(ph(eff.out))}" inputmode="decimal" style="width:62px" title="سعر بيع الخارج لكل مليون توكن — جنيه">
      <button class="btn btn-sm" type="submit">حفظ</button>
      ${eff.seeded ? '<span class="small muted">بيستخدم سعر الموديل لحد ما تحدد</span>' : ""}
      ${eff.capped ? '<span class="badge bad" title="سعر البيع محدود بسعر الموديل المنشور">محدود بسعر الموديل</span>' : ""}
    </form>`;
}

// هامش الربح لكل نموذج: نسبة اللي بيفضل بعد تكلفة المزوّد.
function marginBadge(m, t, c) {
  if (!c) return '<span class="small muted">الهامش مش معروف — سجّل تكلفة المزوّد</span>';
  const mg = targetMargin(m, t, c);
  if (mg.free) return '<span class="badge ok" title="النموذج مجاني عند المزوّد: كل اللي العميل بيدفعه ربح">ربح صافي · مجاني عند المزوّد</span>';
  const pct = (v) => (v === null ? "—" : `${v.toFixed(1)}%`);
  const loss = (mg.out !== null && mg.out < 0) || (mg.in !== null && mg.in < 0);
  return `<span class="badge ${loss ? "bad" : "ok"}" title="هامش الخارج / هامش الداخل">${pct(mg.out)} <span class="small muted">إخراج</span> · ${pct(mg.in)} <span class="small muted">إدخال</span></span>`;
}

function targetsBlock(m, list, keys, providerModels, addKeyId, addModel, costs = {}) {
  const rows = list.length
    ? list
        .map((t, i) => `<tr>
      <td class="num">${i + 1}</td>
      <td><span class="badge">${escapeHtml(t.provider_name || t.provider_id)}</span><br><span class="small muted" dir="ltr">${escapeHtml((() => { try { return new URL(t.provider_base || "").host; } catch { return ""; } })())}</span><br><span class="small muted">${escapeHtml(t.key_label || "")} ${escapeHtml(t.key_hint || "")}</span></td>
      <td class="mono small" dir="ltr">${escapeHtml(t.upstream)}</td>
      <td>${Number(t.enabled) === 1 ? '<span class="badge ok">مفعّل</span>' : '<span class="badge bad">موقوف</span>'}</td>
      <td>${costCell(m, t, costs[`${t.provider_id}|${t.upstream}`])}</td>
      <td>${sellCell(m, t, costs[`${t.provider_id}|${t.upstream}`])}</td>
      <td>${marginBadge(m, t, costs[`${t.provider_id}|${t.upstream}`])}</td>
      <td class="small ${t.last_error ? "" : "muted"}" style="max-width:230px">${t.last_error ? `<span style="color:#b42318">${escapeHtml(String(t.last_error).slice(0, 70))}</span>` : t.last_ok_at ? `رد آخر مرة ${escapeHtml(fmtWhen(t.last_ok_at))}` : "لسه ما اشتغلش"}</td>
      <td class="actions" style="white-space:nowrap">
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/up" style="display:inline"><button class="btn btn-sm" type="submit" title="فوق">↑</button></form>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/down" style="display:inline"><button class="btn btn-sm" type="submit" title="تحت">↓</button></form>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/toggle" style="display:inline"><button class="btn btn-sm" type="submit">${Number(t.enabled) === 1 ? "إيقاف" : "تفعيل"}</button></form>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/${encodeURIComponent(t.id)}/delete" style="display:inline"><button class="btn btn-sm" type="submit">حذف</button></form>
      </td>
    </tr>`)
        .join("")
    : `<tr><td colspan="9" class="muted center">مفيش نماذج مربوطة. الموديل ده مش هيشتغل لحد ما تضيف نموذج.</td></tr>`;

  const keyOpts = keys.length
    ? keys.map((k) => `<option value="${escapeHtml(k.id)}"${addKeyId === k.id ? " selected" : ""}>${escapeHtml(k.provider_name)} — ${escapeHtml(k.label)} (${escapeHtml(k.key_hint)})</option>`).join("")
    : `<option value="">مفيش مفاتيح — ضيف مزوّد ومفتاح الأول</option>`;

  let addList = "";
  if (addKeyId && addModel === m.name) {
    const k = keys.find((x) => x.id === addKeyId);
    const models = k ? providerModels[k.provider_id]?.models || [] : [];
    addList = models.length
      ? `<form method="post" action="/admin/models/${encodeURIComponent(m.name)}/targets/add" style="margin-top:10px" data-addlist>
          <input type="hidden" name="key_id" value="${escapeHtml(addKeyId)}">
          <input type="search" class="addsearch" placeholder="ابحث في نماذج المفتاح…" autocomplete="off">
          <div class="addrows">
            ${models.map((id) => `<label class="addrow"><input type="checkbox" name="upstream" value="${escapeHtml(id)}"><span class="mono">${escapeHtml(id)}</span></label>`).join("")}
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
      <span class="small muted">الترتيب = الأولوية. أول نموذج مفعّل هو الأساسي، ولو فشل بنجرّب اللي بعده لوحده. الفاتورة بتتحسب بسعر النموذج اللي رد فعلًا، ومش بتعدّي سعر الموديل اللي فوق.</span>
    </div>
    <div style="overflow-x:auto"><table><thead><tr><th>#</th><th>المفتاح</th><th>الموديل عند المزوّد</th><th>الحالة</th><th>تكلفة المزوّد (داخلي)</th><th>سعر البيع (جنيه/مليون)</th><th>الهامش</th><th>آخر نتيجة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <form method="get" action="/admin/models" style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">
      <input type="hidden" name="model" value="${escapeHtml(m.name)}">
      <select name="addkey" style="max-width:420px">${keyOpts}</select>
      <button class="btn btn-sm" type="submit">اعرض نماذج المفتاح</button>
      <span class="small muted">تختار مفتاح، تشوف موديلاته، تعلّم اللي عايزه، ويتضافوا بالترتيب.</span>
    </form>
    ${addList}
  </div>`;
}

function freeInput(iso) {
  if (!iso) return "";
  const d = new Date(String(iso));
  if (!Number.isFinite(d.getTime())) return "";
  try {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
    const v = (t) => (p.find((x) => x.type === t) || {}).value || "";
    return `${v("year")}-${v("month")}-${v("day")}T${v("hour") === "24" ? "00" : v("hour")}:${v("minute")}`;
  } catch (e) {
    return "";
  }
}

function levelCard(m, providers, providerModels = {}, targets = [], keys = [], addKeyId = "", addModel = "", costs = {}) {
  const priced = isPriced(m);
  const icon = FAMILY_ICON[m.family] || FAMILY_ICON.onyx;
  const digits = String(m.level || "").replace(/\D/g, "");
  const lvlCls = "l" + (digits ? Number(digits) % 6 : 0);
  const lvlTxt = m.level ? `مستوى ${escapeHtml(String(m.level))}` : "بدون مستوى";
  const freeNow = isFreeNow(m);
  const freeTxt = freeNow ? freeUntilLabel(m) : "";
  const priceTxt = freeNow
    ? `<span class="badge ok">مجاني لحد ${escapeHtml(freeTxt || "التاريخ المحدد")}</span> <span class="small muted">بعدها ${escapeHtml(String(m.price_in_egp))} / ${escapeHtml(String(m.price_out_egp))} ج.م</span>`
    : priced
      ? `${escapeHtml(String(m.price_in_egp))} / ${escapeHtml(String(m.price_out_egp))} ج.م`
      : '<span class="badge bad">السعر لسه مش متحدد</span>';
  const onTargets = targets.filter((t) => Number(t.enabled) === 1).length;
  const toggleLabel = m.enabled ? "إيقاف" : "تفعيل";
  const tid = "mt-" + String(m.name).replace(/[^a-z0-9]/gi, "");
  const row = `<details class="mrow" data-name="${escapeHtml(String(m.name).toLowerCase())}" data-label="${escapeHtml(String(m.label || "").toLowerCase())}" data-level="${escapeHtml(digits || "0")}" data-state="${m.enabled ? "on" : "off"}">
    <summary>
      <span class="mico24 c-ico">${icon}</span>
      <span class="mname c-name"><b>${escapeHtml(m.label || m.name)}</b><i>${escapeHtml(m.name)}</i></span>
      <span class="lvl ${lvlCls} c-lvl">${lvlTxt}</span>
      <span class="mprice2 ${priced ? "" : "na"} c-price">${priceTxt}</span>
      <span class="c-state">${m.enabled ? '<span class="badge ok">مفعّل</span>' : '<span class="badge bad">موقوف</span>'}</span>
      <span class="macts c-acts">
        <a class="mact" href="/playground?model=${encodeURIComponent(m.name)}" title="تجربة الموديل" aria-label="تجربة الموديل">${IC.play}</a>
        <form method="post" action="/admin/models/${encodeURIComponent(m.name)}/toggle" style="display:inline"><button class="mact" type="submit" title="${toggleLabel}" aria-label="${toggleLabel}">${IC.power}</button></form>
        <span class="mact primary" title="تعديل" aria-label="تعديل">${IC.pencil}</span>
      </span>
    </summary>
    <div class="mbody">
      <div class="mtabs" id="${tid}">
        <div class="mtabbar">
          <button class="mtab on" type="button" data-mtab="basic">أساسي</button>
          <button class="mtab" type="button" data-mtab="caps">الإمكانيات</button>
          <button class="mtab" type="button" data-mtab="keys">المفاتيح <span class="mtabnum">${targets.length}</span></button>
          <button class="mtab" type="button" data-mtab="limits">الحدود والأسعار</button>
        </div>

        <form method="post" action="/admin/models/${escapeHtml(m.name)}">
          <div class="mpane on" data-pane="basic">
            <div class="grid c2" style="gap:10px">
              <div><label>الاسم الظاهر</label><input name="label" value="${escapeHtml(m.label)}" maxlength="40"></div>
              <div><label>المعرّف</label><input value="${escapeHtml(m.name)}" dir="ltr" disabled></div>
              <div><label>المستوى</label><input name="level" value="${escapeHtml(m.level || "")}" maxlength="10" dir="ltr"></div>
              <div><label>الحالة</label>
                <label style="display:flex;align-items:center;gap:8px;margin:0;height:40px">
                  <input type="checkbox" name="enabled" value="1" ${m.enabled ? "checked" : ""} style="width:18px;height:18px"> مفعّل للمستخدمين
                </label>
              </div>
            </div>
            <label style="margin-top:12px">الوصف</label>
            <input name="description" value="${escapeHtml(m.description)}" maxlength="200">
          </div>

          <div class="mpane" data-pane="caps">
            <label style="margin:0 0 6px">إمكانيات الموديل</label>
            <div class="capwrap">${capBoxes(m)}</div>
          </div>

          <div class="mpane" data-pane="limits">
            <div class="grid c2" style="gap:10px">
              <div><label>سعر الداخل — جنيه لكل مليون توكن</label>
                <input name="price_in_egp" dir="ltr" inputmode="decimal" value="${Number.isFinite(m.price_in_egp) ? m.price_in_egp : ""}" placeholder="غير محدد"></div>
              <div><label>سعر الخارج — جنيه لكل مليون توكن</label>
                <input name="price_out_egp" dir="ltr" inputmode="decimal" value="${Number.isFinite(m.price_out_egp) ? m.price_out_egp : ""}" placeholder="غير محدد"></div>
            </div>
            <label style="margin-top:12px">مجاني لحد تاريخ (بتوقيت القاهرة) — فاضي يعني مش مجاني</label>
            <input type="datetime-local" name="free_until" dir="ltr" value="${freeInput(m.free_until)}">
            <p class="small muted" style="margin:8px 0 0">قبل التاريخ ده الطلب بيتخصم بصفر، وبعده بيرجع لسعر البيع اللي فوق تلقائيًا.</p>
            <p class="small muted" style="margin:10px 0 0">من غير سعر، الطلب بيرجّع خطأ واضح بدل ما يحسب رقم غلط.</p>
          </div>

          <div class="msticky">
            <button class="btn btn-primary btn-sm" type="submit">حفظ</button>
            <button class="btn btn-sm" type="button" data-mclose>إلغاء</button>
            <span class="small muted">${onTargets ? `${onTargets} نموذج مفعّل` : "مفيش نماذج مربوطة"}</span>
          </div>
        </form>

        <div class="mpane" data-pane="keys">
          ${targetsBlock(m, targets, keys, providerModels, addKeyId, addModel, costs)}
        </div>
      </div>
    </div>
  </details>`;
  return row;
}

export function adminPage({
  graceDays = 30,
  admin,
  freeCap = 300,
  googleVerify = "",
  assistant = null,
  targets = {},
  keys = [],
  costs = {},
  addKey = "",
  addModel = "",
  families = [],
  models = [],
  providers = [],
  providerKeys = {},
  users = [],
  unverifiedDays = 7,
  unverifiedRemind = 1,
  unverifiedExemptDay = "",
  deletedUsers = [],
  userTab = "live",
  liveTotal = null,
  deletedTotal = null,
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
  notifList = [],
  notifPreview = null,
  notifForm = {},
  target = null,
  moneyToken = "",
  userQuery = "",
  ownerId = "",
  targetRequests = [],
  targetTopModels = [],
  targetSpend = [],
  targetLastRequest = null,
  targetKeys = 0,
  targetKeyList = [],
  filterUser = "",
  filterModel = "",
  providerModels = {},
  providerHealth = {},
  payInfo = {},
  identity = { on: true, template: "" },
  identityBlocks = [],
}) {
  const familyBlocks = families.length
    ? families
        .map((f) => {
          const levels = models.filter((m) => m.family === f.name);
          const cards = levels.length
            ? levels.map((m) => levelCard(m, providers, providerModels, targets[m.name] || [], keys, addKey, addModel, costs)).join("")
            : `<p class="small muted">مفيش مستويات في العائلة دي لسه.</p>`;
          return `<details class="famcard">
            <summary>
              <b>${escapeHtml(f.label)}</b>
              <span class="mono small muted" dir="ltr">${escapeHtml(f.name)}</span>
              <span class="fcount">${levels.length} مستوى</span>
              <span class="fchev">${IC.chev}</span>
            </summary>
            <div class="fbody">
            <p class="small muted" style="margin:0 0 8px">${escapeHtml(f.description || "")}</p>
            <div class="mlist">${cards}</div>
            <p class="small muted mempty" style="display:none">مفيش موديل مطابق للفلتر في العائلة دي.</p>
            <form method="post" action="/admin/models/new" class="row" style="margin-top:6px">
              <input type="hidden" name="family" value="${escapeHtml(f.name)}">
              <input name="level" placeholder="مستوى جديد — مثال 6" dir="ltr" style="max-width:150px" required>
              <input name="label" placeholder="الاسم الظاهر — مثال Suly Onyx 6">
              <input name="description" placeholder="وصف قصير">
              <button class="btn btn-sm" type="submit">أضف مستوى</button>
            </form>
            </div>
          </details>`;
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
                    <form method="post" action="/admin/providers/${escapeHtml(p.id)}/keys/${escapeHtml(k.id)}/delete" data-confirm="حذف المفتاح نهائيًا؟" data-confirm-title="حذف المفتاح" data-confirm-label="حذف"><button class="btn btn-sm btn-danger" type="submit">حذف</button></form>
                  </div></td>
                </tr>`
                )
                .join("")
            : `<tr><td colspan="5" class="muted center">مفيش مفاتيح. أضف مفتاح عشان المزوّد يشتغل.</td></tr>`;
          const h = providerHealth[p.id];
          const latest = h && h.latest ? h.latest : null;
          const okNow = latest ? Number(latest.ok) === 1 : null;
          const healthLine = latest
            ? `<div class="small" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 8px">
                 <span class="badge ${okNow ? "ok" : "bad"}">${okNow ? "شغال" : `واقع${latest.code ? " · " + escapeHtml(latest.code) : ""}`}</span>
                 <span class="muted">${okNow ? "شغال" : "واقع"} من ${escapeHtml(fmtWhenSeconds(h.since))} · آخر فحص ${escapeHtml(fmtWhenSeconds(latest.checked_at))} · ${latest.models_count} موديل · ${latest.ms}ms</span>
                 ${latest.balance ? `<span class="badge warn">رصيد المزوّد ${escapeHtml(latest.balance)}</span>` : ""}
                 ${!okNow && latest.error ? `<span class="small" style="color:#b42318">${escapeHtml(String(latest.error).slice(0, 90))}</span>` : ""}
                 ${h.runtimeError ? `<span class="small muted">آخر خطأ في طلب حقيقي: <span class="mono" dir="ltr">${escapeHtml(h.runtimeError.upstream)}</span> ${escapeHtml(String(h.runtimeError.last_error).slice(0, 60))}</span>` : ""}
               </div>`
            : `<div class="small muted" style="margin:0 0 8px">لسه ما اتفحصش — اضغط «افحص المزوّد».</div>`;
          const healthBtn = `<form method="post" action="/admin/providers/${escapeHtml(p.id)}/check" style="display:inline;margin:0 0 8px"><button class="btn btn-sm" type="submit">افحص المزوّد</button></form>`;
          const healthHistory = h && h.history.length
            ? `<details style="margin:0 0 8px"><summary class="small muted" style="cursor:pointer">سجل الفحوص (${h.history.length})</summary><div class="small mono" dir="ltr" style="margin-top:6px;line-height:1.8">${h.history
                .map((r) => `${escapeHtml(fmtWhenSeconds(r.checked_at))} · ${Number(r.ok) === 1 ? "OK" : escapeHtml(r.code || "ERR")} · HTTP ${r.http_status || "-"} · ${r.models_count} models · ${r.ms}ms${r.balance ? " · " + escapeHtml(r.balance) : ""}`)
                .join("<br>")}</div></details>`
            : "";
          return `<div class="modelcard" style="border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:12px;background:var(--panel)">
            <div class="sec-title" style="margin:0 0 8px"><span style="font-weight:700">${escapeHtml(p.name)}</span><span class="mono small muted">${escapeHtml(p.base_url)}</span></div>
            ${healthLine}
            ${healthBtn}
            ${healthHistory}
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

  // المالك بيتعلّم ببادج لوحده جنب نوع الحساب + علامة توثيق، عشان يبان إنه مش أدمن عادي.
  const ownerBadges = (u) =>
    u.id === ownerId
      ? '<span class="badge owner">مالك</span>' + (u.email_verified_at ? '<span class="badge vok" title="البريد موثّق">✓ موثّق</span>' : "")
      : "";
  const typeBadge = (u) =>
    (u.role === "admin" ? '<span class="badge warn">أدمن</span>' : '<span class="badge">مستخدم</span>') + ownerBadges(u);
  const statusPill = (u) =>
    u.status === "deleted"
      ? `<span class="badge bad">محذوف</span>${u.purge_after ? `<span class="small muted">مسح نهائي ${escapeHtml(String(u.purge_after).slice(0, 10))}</span>` : ""}`
      : u.status === "active"
        ? '<span class="badge ok">شغال</span>'
        : '<span class="badge bad">موقوف</span>';

  // القايمة للعرض بس: أي تعديل على الحساب بيتم من جوه صفحته.
  const userRows = users.length
    ? users
        .map((u) => {
          const initial = escapeHtml(String(u.name || u.email || "?").trim().charAt(0).toUpperCase() || "?");
          const nLow = String(u.name || "").toLowerCase();
          const eLow = String(u.email || "").toLowerCase();
          return `<a class="urow" href="/admin/users/${escapeHtml(u.id)}" data-name="${escapeHtml(nLow)}" data-email="${escapeHtml(eLow)}">
          <span class="uid">
            <span class="uav">${initial}</span>
            <span class="uinfo">
              <span class="uname">${escapeHtml(u.name || "—")}</span>
              <span class="small muted mono" dir="ltr">${escapeHtml(u.email)}</span>
            </span>
          </span>
          <span class="utype">${typeBadge(u)}</span>
          <span class="ust">${statusPill(u)}</span>
          <span class="unum"><span class="ul">الرصيد</span><span class="uv">${fmtEgpAuto(u.balance_micros)}</span></span>
          <span class="unum"><span class="ul">آخر استخدام</span><span class="uv">${u.last_used ? escapeHtml(fmtWhen(u.last_used)) : "—"}</span></span>
          <span class="uchev">‹</span>
        </a>`;
        })
        .join("")
    : `<p class="small muted center" style="margin:18px 0">${userQuery ? "مفيش حساب بالاسم أو البريد ده." : "مفيش مستخدمين."}</p>`;

  // الحسابات المحذوفة: قايمة لوحدها، ومعاها تاريخ المسح النهائي وزرار استرجاع واضح.
  const deletedRows = deletedUsers.length
    ? deletedUsers
        .map((u) => {
          const initial = escapeHtml(String(u.name || u.email || "?").trim().charAt(0).toUpperCase() || "?");
          return `<div class="drow">
        <div style="min-width:0;flex:1 1 200px">
          <a class="dlink" href="/admin/users/${escapeHtml(u.id)}">
            <span class="uav">${initial}</span>
            <span class="uinfo"><span class="uname">${escapeHtml(u.name || "—")}</span>
            <span class="small muted mono" dir="ltr">${escapeHtml(u.email)}</span></span>
          </a>
          <div class="dmeta">
            <span class="badge bad">محذوف</span>
            <span class="small muted">${u.purge_after ? "مسح نهائي " + escapeHtml(String(u.purge_after).slice(0, 10)) : "مفيش تاريخ مسح"}</span>
            <span class="small muted">الرصيد ${fmtEgpAuto(u.balance_micros)}</span>
          </div>
        </div>
        <form method="post" action="/admin/users/${escapeHtml(u.id)}/restore">
          <input type="hidden" name="back" value="deleted">
          <button class="btn-ok" type="submit">استرجاع الحساب</button>
        </form>
      </div>`;
        })
        .join("")
    : `<p class="small muted center" style="margin:18px 0">${userQuery ? "مفيش حساب محذوف بالاسم أو البريد ده." : "مفيش حسابات محذوفة."}</p>`;

  const pending = topups.filter((t) => t.status === "pending" || t.status === "review");
  const topupRows = topups.length
    ? topups
        .map((t) => {
          const badge =
            t.status === "approved"
              ? '<span class="badge ok">اتوافق</span>'
              : t.status === "rejected"
                ? '<span class="badge bad">مرفوض</span>'
                : t.status === "canceled"
                  ? '<span class="badge">ملغي</span>'
                  : t.status === "review"
                    ? '<span class="badge warn">بانتظار المراجعة</span>'
                    : '<span class="badge warn">بانتظار التحويل</span>';
          const open = ["pending", "review"].includes(t.status);
          return `<tr>
          <td class="mono small" dir="ltr">${escapeHtml(t.code || t.id.slice(-6))}</td>
          <td class="small mono">${escapeHtml(t.email || t.user_id)}</td>
          <td class="num">${Number(t.amount_egp || 0).toFixed(2)} ج.م</td>
          <td class="small">${escapeHtml(methodLabel(t.method) || "—")}<br><span class="mono small muted" dir="ltr">${escapeHtml(t.sender || "")}</span>${t.note ? `<div class="small muted" style="margin-top:4px">${escapeHtml(t.note)}</div>` : ""}</td>
          <td class="mono small">${escapeHtml(fmtWhen(t.created_at))}</td>
          <td style="min-width:150px">${badge}${t.status === "rejected" && t.reject_reason ? `<div class="small muted" style="margin-top:4px;min-width:150px;max-width:230px;line-height:1.6">سبب الرفض: ${escapeHtml(t.reject_reason)}</div>` : ""}</td>
          <td>${t.proof_at
            ? `<a class="btn btn-sm" href="/admin/topups/${encodeURIComponent(t.id)}/proof" target="_blank" rel="noopener">عرض الإيصال</a>`
            : '<span class="muted small">مفيش إيصال</span>'}</td>
          <td>${open
            ? `<div class="actions">
                 <form method="post" action="/admin/topups/${escapeHtml(t.id)}/approve"><button class="btn btn-sm btn-ok" type="submit">موافقة وإضافة</button></form>
                 <details class="rejbox">
                   <summary class="btn btn-sm btn-danger">رفض</summary>
                   <form method="post" action="/admin/topups/${escapeHtml(t.id)}/reject" class="rejform">
                     <input name="reason" placeholder="سبب الرفض (مطلوب)" required maxlength="300" aria-label="سبب الرفض">
                     <button class="btn btn-sm btn-danger" type="submit">تأكيد الرفض</button>
                   </form>
                 </details>
               </div>`
            : '<span class="muted small">—</span>'}</td>
        </tr>`;
        })
        .join("")
    : `<tr><td colspan="8" class="muted center">مفيش طلبات شحن لسه.</td></tr>`;

  // المحوّل اللي رد فعليًا + أي محاولات فشلت قبله (fallback)
  const logTarget = (r) => {
    let failed = [];
    try { failed = JSON.parse(r.attempts || "[]"); } catch { failed = []; }
    const answered = r.target_label ? `<span class="mono" dir="ltr">${escapeHtml(r.target_label)}</span>` : '<span class="muted">—</span>';
    const fb = failed.length ? `<br><span class="badge warn">جرّب ${failed.length} قبله: ${escapeHtml(failed.map((f) => f.label).join("، "))}</span>` : "";
    const provCost = Number(r.target_cost_micros);
    const known = Number.isFinite(provCost) && provCost >= 0;
    const profit = (Number(r.cost_micros) || 0) - provCost;
    const money = known
      ? `<br><span class="small muted">تكلفة المزوّد ${fmtEgpAuto(provCost)} · ربح ${fmtEgpAuto(profit)}</span>`
      : "";
    return answered + fb + money;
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


  const levelOptions = Array.from(new Set(models.map((m) => String(m.level || "").trim()).filter(Boolean)))
    .sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0))
    .map((l) => `<option value="${escapeHtml(l)}">مستوى ${escapeHtml(l)}</option>`)
    .join("");
  const modelsFilter = `<div class="mfilters">
      <input id="mf-q" type="search" placeholder="ابحث بالاسم أو المعرّف…" autocomplete="off">
      <select id="mf-lvl"><option value="">كل المستويات</option>${levelOptions}</select>
      <select id="mf-state"><option value="">كل الحالات</option><option value="on">مفعّل</option><option value="off">موقوف</option></select>
    </div>`;

  const modelsCard = `<div class="card" style="margin-top:18px">
    <div class="sec-title"><h2>الموديلات والمستويات</h2><span class="small muted">الأسعار بالجنيه المصري لكل مليون توكن</span></div>
    ${modelsFilter}
    ${familyBlocks}
    <script>
      (function(){
        // تابات صفحة تعديل الموديل + قايمة المفاتيح المضغوطة
        document.addEventListener("click", function(e){
          var t = e.target.closest ? e.target.closest(".mtab") : null;
          if (t) {
            var box = t.closest(".mtabs");
            var key = t.getAttribute("data-mtab");
            box.querySelectorAll(".mtab").forEach(function(x){ x.classList.toggle("on", x === t); });
            box.querySelectorAll(".mpane").forEach(function(x){ x.classList.toggle("on", x.getAttribute("data-pane") === key); });
            return;
          }
          var close = e.target.closest ? e.target.closest("[data-mclose]") : null;
          if (close) {
            var det = close.closest("details.mrow");
            if (det) det.open = false;
          }
        });
        document.addEventListener("input", function(e){
          if (!e.target.classList || !e.target.classList.contains("addsearch")) return;
          var form = e.target.closest("[data-addlist]");
          var term = e.target.value.trim().toLowerCase();
          form.querySelectorAll(".addrow").forEach(function(row){
            row.style.display = !term || row.textContent.toLowerCase().indexOf(term) !== -1 ? "" : "none";
          });
        });
      })();
      (function(){
        var q = document.getElementById("mf-q"), lvl = document.getElementById("mf-lvl"), st = document.getElementById("mf-state");
        if(!q) return;
        function apply(){
          var term = (q.value || "").trim().toLowerCase();
          var want = lvl.value, state = st.value;
          var active = Boolean(term || want || state);
          document.querySelectorAll(".famcard").forEach(function(f){ f.open = active; });
          document.querySelectorAll(".mrow").forEach(function(row){
            var name = row.getAttribute("data-name") || "", label = row.getAttribute("data-label") || "";
            var okName = !term || name.indexOf(term) !== -1 || label.indexOf(term) !== -1;
            var okLvl = !want || row.getAttribute("data-level") === want;
            var okState = !state || row.getAttribute("data-state") === state;
            row.style.display = (okName && okLvl && okState) ? "" : "none";
          });
          document.querySelectorAll(".mlist").forEach(function(list){
            var any = Array.prototype.some.call(list.querySelectorAll(".mrow"), function(r){ return r.style.display !== "none"; });
            var empty = list.parentNode.querySelector(".mempty");
            if(empty) empty.style.display = any ? "none" : "";
          });
        }
        [q, lvl, st].forEach(function(el){ el.addEventListener("input", apply); el.addEventListener("change", apply); });
      })();
    </script>
    <form method="post" action="/admin/families" class="row" style="margin-top:6px">
      <input name="name" placeholder="اسم العائلة بالإنجليزي — مثال nova" dir="ltr" style="max-width:220px" required>
      <input name="label" placeholder="الاسم الظاهر — مثال Suly Nova">
      <input name="description" placeholder="وصف العائلة">
      <button class="btn btn-sm btn-primary" type="submit">أضف عائلة</button>
    </form>
  </div>`;

  const providersCard = `<div class="card">
    <div class="sec-title"><h2>المزوّدون والمفاتيح</h2><span class="small muted">المفاتيح متشفّرة ومش بتظهر تاني بعد الحفظ</span></div>
    <form method="post" action="/admin/providers/check" style="margin:0 0 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <button class="btn btn-primary btn-sm" type="submit">فحص كل المزوّدين</button>
      <span class="small muted">GET على قائمة الموديلات والرصيد بس — من غير أي توليد، صفر توكنز</span>
    </form>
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
      <thead><tr><th>كود الطلب</th><th>المستخدم</th><th class="num">المبلغ</th><th>الطريقة والرقم</th><th>الوقت</th><th>الحالة</th><th>الإيصال</th><th></th></tr></thead>
      <tbody>${topupRows}</tbody>
    </table></div>
  </div>`;

  const liveCount = liveTotal === null ? users.length : liveTotal;
  const delCount = deletedTotal === null ? deletedUsers.length : deletedTotal;
  const usersCard = `<div class="card">
    <div class="sec-title"><h2>المستخدمون</h2><span class="small muted">${liveCount} حساب شغال${delCount ? ` · ${delCount} محذوف` : ""}${userQuery ? ` · بحث: ${escapeHtml(userQuery)}` : ""} · اضغط على أي حساب تفتح صفحته وتعدّل منه</span></div>
    <div class="utabs">
      <a class="utab ${userTab === "deleted" ? "" : "on"}" href="/admin/users">المستخدمون <b>${liveCount}</b></a>
      <a class="utab ${userTab === "deleted" ? "on" : ""}" href="/admin/users?tab=deleted">المحذوفة <b>${delCount}</b></a>
    </div>
    ${
      userTab === "deleted"
        ? `<p class="small muted" style="margin:0 0 12px">الحسابات دي مقفولة ومتشالة من القايمة الأساسية، ولسه في فترة السماح. «استرجاع الحساب» بيرجّعها فورًا قبل تاريخ المسح النهائي.</p>
    <form method="get" action="/admin/users" class="usearch" onsubmit="return false">
      <input type="hidden" name="tab" value="deleted">
      <input id="uSearch" name="q" value="${escapeHtml(userQuery)}" placeholder="ابحث بالاسم أو البريد — بتفلتر وانت بتكتب" aria-label="بحث في الحسابات المحذوفة" autocomplete="off">
    </form>
    <p id="uEmpty" class="small muted center" style="display:none;margin:14px 0">مفيش حساب مطابق للبحث.</p>
    ${deletedRows}`
        : `<form method="get" action="/admin/users" class="usearch" onsubmit="return false">
      <input id="uSearch" name="q" value="${escapeHtml(userQuery)}" placeholder="ابحث بالاسم أو البريد — بتفلتر وانت بتكتب" aria-label="بحث في المستخدمين" autocomplete="off">
    </form>
    <p id="uEmpty" class="small muted center" style="display:none;margin:14px 0">مفيش حساب مطابق للبحث.</p>
    <div class="uhead">
      <span>الحساب</span><span>النوع</span><span>الحالة</span><span class="num">الرصيد</span><span class="num">آخر استخدام</span><span></span>
    </div>
    ${userRows}`
    }
  </div>
  <script>
  (function () {
    var box = document.getElementById('uSearch');
    if (!box) return;
    var rows = [].slice.call(document.querySelectorAll('a.urow'));
    if (!rows.length) return;
    var host = rows[0].parentNode;
    var empty = document.getElementById('uEmpty');
    var timer = null;
    function rank(el, q) {
      var n = el.getAttribute('data-name') || '';
      var e = el.getAttribute('data-email') || '';
      if (n.indexOf(q) === 0 || e.indexOf(q) === 0) return 2; // بيبدأ بالحروف — الأول
      if (n.indexOf(q) > -1 || e.indexOf(q) > -1) return 1;   // فيه الحروف في النص
      return 0;
    }
    function apply() {
      var q = box.value.trim().toLowerCase();
      var shown = 0;
      var hits = [];
      rows.forEach(function (el) {
        var s = q ? rank(el, q) : 1;
        var on = !q || s > 0;
        el.style.display = on ? '' : 'none';
        if (on) { shown++; hits.push({ el: el, s: s }); }
      });
      if (q) {
        hits.sort(function (a, b) { return b.s - a.s; });
        hits.forEach(function (h) { host.appendChild(h.el); });
      } else {
        rows.forEach(function (el) { host.appendChild(el); });
      }
      if (empty) empty.style.display = shown ? 'none' : '';
    }
    box.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(apply, 180);
    });
    if (box.value.trim()) apply();
  })();
  </script>`;

  // ملخّص الربح من السطور اللي فيها محوّل معروف — السطور القديمة اللي مالهاش محوّل مسجّل مش بتتحسب.
  const logTotals = (() => {
    let revenue = 0, cost = 0, known = 0;
    for (const r of log || []) {
      const c = Number(r.target_cost_micros);
      if (!r.target_label || !Number.isFinite(c) || c < 0) continue;
      revenue += Number(r.cost_micros) || 0;
      cost += c;
      known += 1;
    }
    if (!known) return "";
    return ` · <span class="small muted">${known} طلب بمحوّل معروف: محصّل ${fmtEgpAuto(revenue)} · تكلفة ${fmtEgpAuto(cost)} · ربح ${fmtEgpAuto(revenue - cost)}</span>`;
  })();

  const logCard = `<div class="card">
    <div class="sec-title"><h2>سجل الطلبات</h2><span class="small muted">آخر ٦٠ طلب على البوابة${logTotals}</span></div>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>الوقت</th><th>المستخدم</th><th>الموديل</th><th>المحوّل اللي رد</th><th class="num hide-sm">داخلة</th><th class="num hide-sm">خارجة</th><th class="num">التكلفة</th><th class="hide-sm">الحالة</th></tr></thead>
      <tbody>${logRows}</tbody>
    </table></div>
  </div>`;

  const signupCard = `<div class="card">
    <div class="sec-title"><h2>تفعيل الدعوات</h2><span class="badge ${open ? "" : "ok"}">${open ? "مقفول — التسجيل مفتوح" : "مفعّل — التسجيل بكود"}</span></div>
    <p class="small muted">${open ? "التسجيل مفتوح لأي حد من غير كود. الأكواد القديمة لسه محفوظة تحت ومش بتظهر للمستخدمين." : "التسجيل محتاج كود دعوة، وصفحة إنشاء الحساب بتطلب الكود."}</p>
    <form method="post" action="/admin/signup-mode">
      <input type="hidden" name="invites" value="${open ? "1" : "0"}">
      <button class="btn ${open ? "" : "btn-primary"}" type="submit">${open ? "فعّل الدعوات" : "اقفل الدعوات وافتح التسجيل"}</button>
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

  const payCard = `<div class="card">
    <div class="sec-title"><h2>بيانات التحويل</h2><span class="small muted">اللي بتظهر للمستخدم في صفحة الشحن</span></div>
    <p class="small muted">سيب أي خانة فاضية لو لسه مش متحددة — الصفحة بتقول «بيانات التحويل هتظهر قريبًا» بدل ما تعرض رقم غلط.</p>
    <form method="post" action="/admin/settings/pay">
      <div class="grid c2" style="gap:10px">
        <div><label>رقم محفظة فودافون كاش / المحفظة</label><input name="pay_wallet_number" dir="ltr" value="${escapeHtml(payInfo.pay_wallet_number || "")}" placeholder="01xxxxxxxxx"></div>
        <div><label>اسم صاحب المحفظة</label><input name="pay_wallet_name" value="${escapeHtml(payInfo.pay_wallet_name || "")}"></div>
        <div><label>عنوان انستاباي</label><input name="pay_instapay" dir="ltr" value="${escapeHtml(payInfo.pay_instapay || "")}" placeholder="name@instapay"></div>
        <div><label>اسم البنك</label><input name="pay_bank_name" value="${escapeHtml(payInfo.pay_bank_name || "")}"></div>
        <div><label>رقم الحساب / IBAN</label><input name="pay_bank_account" dir="ltr" value="${escapeHtml(payInfo.pay_bank_account || "")}"></div>
        <div><label>اسم صاحب الحساب</label><input name="pay_bank_holder" value="${escapeHtml(payInfo.pay_bank_holder || "")}"></div>
      </div>
      <label style="margin-top:12px">ملاحظات تظهر تحت البيانات</label>
      <input name="pay_notes" value="${escapeHtml(payInfo.pay_notes || "")}" maxlength="200">
      <div style="display:flex;gap:8px;align-items:center;margin-top:12px;flex-wrap:wrap">
        <button class="btn btn-primary btn-sm" type="submit">حفظ بيانات التحويل</button>
        <span class="small muted">مفيش أي رقم مكتوب في الكود — كله من هنا.</span>
      </div>
    </form>
  </div>`;

  const googleCard = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>فهرسة جوجل — Search Console</h2><span class="badge ${googleVerify ? "ok" : ""}">${googleVerify ? "متظبط" : "مش متظبط"}</span></div>
    <p class="small">أي كود تحقق تحطه هنا، الملف بيخدم من جذر الموقع على طول: <span class="mono" dir="ltr">/google&lt;الكود&gt;.html</span> وبيرجّع سطر <span class="mono" dir="ltr">google-site-verification</span> الصح — من غير نشر جديد.</p>
    <form method="post" action="/admin/settings/google" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap">
      <div><label>كود التحقق (الكود بس، أو السطر كامل زي ما جوجل بتديه)</label><input name="code" value="${escapeHtml(googleVerify)}" dir="ltr" style="min-width:340px" placeholder="abc123..."></div>
      <button class="btn btn-primary" type="submit">حفظ الكود</button>
    </form>
    ${googleVerify ? `<p class="small" style="margin-top:8px">الملف الحالي: <a href="/google${escapeHtml(googleVerify)}.html" target="_blank" class="mono" dir="ltr">/google${escapeHtml(googleVerify)}.html</a></p>` : ""}
    <p class="small muted" style="margin-top:8px">ملفات الفهرسة الشغالة: <a href="/robots.txt" target="_blank" dir="ltr">robots.txt</a> · <a href="/sitemap.xml" target="_blank" dir="ltr">sitemap.xml</a> · <a href="/llms.txt" target="_blank" dir="ltr">llms.txt</a> · <a href="/llms-full.txt" target="_blank" dir="ltr">llms-full.txt</a></p>
  </div>`;

  const schemaCard = `<div class="card">
    <div class="sec-title"><h2>قاعدة البيانات</h2><span class="small muted">تحديث الهيكل والبيانات الأولية</span></div>
    <p class="small muted">لو ظهرت رسالة إن جدول ناقص، اضغط الزرار ده مرة واحدة.</p>
    <form method="post" action="/admin/schema"><button class="btn btn-sm" type="submit">تحديث قاعدة البيانات</button></form>
  </div>`;

  const cleanupCard = `<div class="card">
    <div class="sec-title"><h2>تنظيف الحسابات غير الموثّقة</h2><span class="small muted">بيشتغل تلقائي كل يوم</span></div>
    <p class="small muted">بيمسح الحسابات اللي عدّت <b>${escapeHtml(String(unverifiedDays))}</b> يوم من غير تأكيد بريد، ورصيدها صفر ومفيش عليها أي طلبات. قبل الحذف بـ<b>${escapeHtml(String(unverifiedRemind))}</b> يوم بيتبعت إيميل تأكيد جديد بكود شغّال. حسابات الأدمن والمالك مش بتتمسح، وكل حذف بيتسجل في السجل.</p>
    <p class="small muted">الحسابات المسجّلة في أو قبل <b>${escapeHtml(unverifiedExemptDay || "—")}</b> مستثناة تمامًا: مفيش عليها تذكير ولا حذف. القاعدة بتشتغل على الحسابات الجديدة اللي بتتسجل بعد التاريخ ده بس.</p>
    <form method="post" action="/admin/maintenance/unverified"><button class="btn btn-sm" type="submit">شغّل التنظيف دلوقتي</button></form>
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

  // مفاتيح المستخدم في لوحة الإدارة: إيقاف مؤقت/تشغيل بدون حذف وبدون تغيير المفتاح نفسه.
  const maskK = (k) => maskKey(k);
  const keyState = (k) => {
    if (k.status === "paused") return '<span class="badge warn">موقوف مؤقتًا</span>';
    if (k.status === "active") return (k.expires_at && Date.parse(k.expires_at) <= Date.now()) ? '<span class="badge bad">منتهي</span>' : '<span class="badge ok">نشط</span>';
    return '<span class="badge bad">متوقف</span>';
  };
  const keyRows = targetKeyList.length
    ? targetKeyList.map((k) => `<tr>
        <td>${escapeHtml(k.label || "مفتاح")}</td>
        <td class="mono" dir="ltr">${escapeHtml(maskK(k))}</td>
        <td>${keyState(k)}</td>
        <td class="num">${Number(k.request_count || 0)}</td>
        <td class="num">${fmtEgpAuto(k.spent_micros || 0)}</td>
        <td class="small muted">${escapeHtml(fmtDay(k.created_at))}</td>
        <td>${k.status === "paused"
          ? `<form class="inline-form" method="post" action="/admin/keys/resume"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button class="btn-ok" type="submit">تشغيل</button></form>`
          : k.status === "active"
            ? `<form class="inline-form" method="post" action="/admin/keys/pause"><input type="hidden" name="id" value="${escapeHtml(k.id)}"><button type="submit">إيقاف مؤقت</button></form>`
            : ""}</td>
      </tr>`).join("")
    : '<tr><td colspan="7" class="muted center">مفيش مفاتيح.</td></tr>';
  const keysCard = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>مفاتيح الـ API</h2><span class="small muted">${targetKeyList.length} مفتاح · الإيقاف المؤقت بيسيب المفتاح وسجله زي ما هما</span></div>
    <div style="overflow-x:auto"><table><thead><tr><th>الاسم</th><th>المفتاح</th><th>الحالة</th><th class="num">الطلبات</th><th class="num">الاستهلاك</th><th>اتعمل</th><th></th></tr></thead><tbody>${keyRows}</tbody></table></div>
  </div>`;
  const recMax = Math.max(1, ...(targetSpend || []).map((d) => Number(d.spend) || 0));
  const recDays = [...(targetSpend || [])].reverse();
  const recordCard = target
    ? `<div class="card" style="margin-bottom:14px">
        <div class="sec-title"><h2>سجل المستخدم</h2><span class="small muted">كل حاجة عن الحساب في مكان واحد</span></div>
        <div class="grid c4">
          <div class="card stat"><div class="label">اتسجل</div><div class="value">${escapeHtml(fmtDay(target.created_at))}</div></div>
          <div class="card stat"><div class="label">آخر طلب</div><div class="value">${targetLastRequest ? escapeHtml(fmtWhen(targetLastRequest.created_at)) : "مفيش"}</div></div>
          <div class="card stat"><div class="label">إجمالي الطلبات</div><div class="value">${Number(target.request_count || 0)}</div></div>
          <div class="card stat"><div class="label">إجمالي الاستهلاك</div><div class="value">${fmtEgpAuto(target.total_spend || 0)}</div></div>
        </div>
        <p class="small muted" style="margin:6px 0 0">
          ${target.email_verified_at ? '<span class="badge ok">البريد موثّق</span>' : '<span class="badge warn">البريد مش موثّق</span>'}
          ${target.google_id ? '<span class="badge ok">جوجل مربوط</span>' : ""}
          ${target.invite_code ? `· كود الدعوة <span class="mono" dir="ltr">${escapeHtml(target.invite_code)}</span>` : ""}
          ${target.restricted_at ? `· اتقيّد ${escapeHtml(fmtWhen(target.restricted_at))}` : ""}
          ${target.deleted_at ? `· اتحذف ${escapeHtml(fmtWhen(target.deleted_at))} · مسح نهائي ${escapeHtml(String(target.purge_after || "").slice(0, 10) || "—")}` : ""}
        </p>
        <div class="sec-title" style="margin-top:14px"><h2>أكتر موديلات بيستخدمها</h2><span class="small muted">${(targetTopModels || []).length} موديل</span></div>
        <div style="overflow-x:auto"><table><thead><tr><th>الموديل</th><th class="num">الطلبات</th><th class="num">التوكنات</th><th class="num">الاستهلاك</th></tr></thead><tbody>${
          (targetTopModels || []).length
            ? targetTopModels
                .map(
                  (m) => `<tr><td><span class="badge">${escapeHtml(m.model)}</span></td><td class="num">${Number(m.n || 0)}</td><td class="num">${fmtTokens(m.tokens)}</td><td class="num">${fmtEgpAuto(m.spend || 0)}</td></tr>`
                )
                .join("")
            : '<tr><td colspan="4" class="muted center">مفيش استخدام لسه.</td></tr>'
        }</tbody></table></div>
        <div class="sec-title" style="margin-top:14px"><h2>الاستهلاك على الوقت</h2><span class="small muted">آخر ${recDays.length} يوم فيه استخدام</span></div>
        <div class="chart">${recDays
          .map(
            (d) => `<div class="col"><div class="fill" style="height:${Math.max(4, Math.round(((Number(d.spend) || 0) / recMax) * 100))}%"></div><span class="small muted">${escapeHtml(String(d.day || "").slice(5))}</span></div>`
          )
          .join("")}</div>
      </div>`
    : "";
  const targetCard = target
    ? `<div class="card" style="margin-bottom:14px">
        <div class="sec-title"><h2>${escapeHtml(target.email)}</h2>
          <span style="display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="badge ${target.role === "admin" ? "warn" : ""}">${target.role === "admin" ? "أدمن" : "مستخدم"}</span>
            ${ownerBadges(target)}
            <span class="badge ${target.status === "active" ? "ok" : "bad"}">${target.status === "active" ? "شغال" : target.status === "deleted" ? "محذوف — في فترة السماح" : "موقوف"}</span>
          </span></div>
        <div class="grid c4">
          <div class="card stat"><div class="label">الرصيد</div><div class="value">${fmtEgpAuto(target.balance_micros)}</div></div>
          <div class="card stat"><div class="label">استهلاك النهارده</div><div class="value">${fmtEgpAuto(target.today_spend || 0)}</div></div>
          <div class="card stat"><div class="label">الحد اليومي</div><div class="value">${target.daily_cap_micros > 0 ? fmtEgpAuto(target.daily_cap_micros) : "بدون"}</div></div>
          <div class="card stat"><div class="label">الطلبات</div><div class="value">${target.request_count || 0}</div><div class="hint">${fmtEgpAuto(target.total_spend || 0)} إجمالي</div></div>
        </div>
        <p class="small muted">${escapeHtml(target.name || "—")} · ${escapeHtml(target.email)} · ${targetKeys} مفتاح · اتسجل ${escapeHtml(fmtDay(target.created_at))}</p>
        <div class="actions" style="gap:10px;flex-wrap:wrap">
          <form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/balance">
            <input type="hidden" name="once" value="${escapeHtml(moneyToken)}">
            <input name="amount" placeholder="١٠٠" dir="ltr" required><button class="btn-ok" type="submit">إضافة رصيد</button>
          </form>
          <form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/cap">
            <input name="cap" placeholder="0" dir="ltr"><button type="submit">تغيير الحد</button>
          </form>
          ${target.role === "admin" ? "" : target.status === "deleted"
            ? `<form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/restore">
            <button class="btn-ok" type="submit">استرجاع الحساب</button>
          </form>`
            : `<form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/restrict">
            <input name="reason" placeholder="سبب التقييد (اختياري)">
            <button class="btn-danger" type="submit">تقييد الحساب</button>
          </form>
          <form class="inline-form" method="post" action="/admin/users/${escapeHtml(target.id)}/unrestrict">
            <button class="btn-ok" type="submit">فك التقييد</button>
          </form>`}
        </div>
        ${target.status === "disabled" && target.restrict_reason ? `<p class="small muted" style="margin:8px 0 0">سبب التقييد: ${escapeHtml(target.restrict_reason)}${target.restricted_at ? " · " + escapeHtml(fmtWhen(target.restricted_at)) : ""}</p>` : ""}
      </div>
      ${target.role === "admin" ? "" : `<div class="card" style="border-color:#f0b4ae">
        <div class="sec-title"><h2>حذف الحساب</h2><span class="badge bad">حذف مؤجل · ${escapeHtml(String(graceDays))} يوم</span></div>
        ${target.status === "deleted"
          ? `<p class="small">الحساب ده مقفول ومتشال من قايمة المستخدمين، وبيتمسح نهائي في <b>${escapeHtml(String(target.purge_after || "").slice(0, 10) || "—")}</b>. لحد التاريخ ده تقدر ترجّعه في أي وقت.</p>
        <form method="post" action="/admin/users/${escapeHtml(target.id)}/restore" style="margin-top:10px">
          <button class="btn-ok" type="submit">استرجاع الحساب</button>
        </form>`
          : `<p class="small">الحساب بيتقفل فورًا (مش هيقدر يدخل ولا يستخدم مفاتيحه)، وبيتشال من القايمة، وبيتمسح نهائي بعد <b>${escapeHtml(String(graceDays))}</b> يوم. تقدر ترجّعه في أي وقت قبل كده.</p>
        ${Number(target.balance_micros) > 0 ? `<div class="flash err" style="margin:8px 0">الحساب فيه رصيد <b>${escapeHtml(fmtEgpAuto(target.balance_micros))}</b> — لو اتشال نهائي الرصيد ده بيضيع ومش بيرجع.</div>` : ""}
        <form method="post" action="/admin/users/${escapeHtml(target.id)}/delete" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px">
          <input name="confirm" placeholder="اكتب ${escapeHtml(target.email)} للتأكيد" dir="ltr" required style="min-width:260px">
          <button class="btn-danger" type="submit">احذف الحساب (${escapeHtml(String(graceDays))} يوم سماح)</button>
        </form>`}
      </div>`}
      ${recordCard}
      ${keysCard}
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

  const identityCard = !identity ? "" : `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>هوية الموديل</h2><span class="badge ${identity.on ? "ok" : ""}">${identity.on ? "مفعّلة" : "مقفولة"}</span></div>
    <p class="small muted">سطر بيتحط أول كل طلب فالموديل يعرّف نفسه إنه من سولي تكنولوجي. لو العميل باعت system بتاعه، بتاعنا بييجي قبله ومش بيلغيه. ومع الأدوات بنستخدم سطر قصير جدًا.</p>
    <form method="post" action="/admin/settings/identity">
      <input type="hidden" name="on" value="${identity.on ? "1" : "0"}">
      <label>نص التعريف <span class="small muted">({model} بيتبدّل باسم الموديل)</span></label>
      <textarea name="template" rows="3" dir="rtl">${escapeHtml(identity.template || "")}</textarea>
      <div class="row" style="margin-top:10px;gap:8px">
        <button class="btn btn-primary" type="submit">حفظ النص</button>
      </div>
    </form>
    <form method="post" action="/admin/settings/identity" style="margin-top:8px">
      <input type="hidden" name="on" value="${identity.on ? "0" : "1"}">
      <input type="hidden" name="template" value="${escapeHtml(identity.template || "")}">
      <button class="btn btn-sm ${identity.on ? "" : "btn-primary"}" type="submit">${identity.on ? "اقفل هوية الموديل" : "فعّل هوية الموديل"}</button>
    </form>
    <div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px">
      <div class="sec-title"><h2 style="font-size:15px">محاولات كسر الهوية</h2><span class="badge ${identityBlocks.length ? "bad" : ""}">${identityBlocks.length} آخر ${identityBlocks.length}</span></div>
      <p class="small muted" style="margin-top:0">كل رد اتوقف لأنه قال إنه من شركة أو مزوّد تاني. السؤال والمقتطف اللي اتوقف.</p>
      ${
        identityBlocks.length
          ? `<div class="tblwrap"><table><thead><tr><th>الوقت</th><th>الموديل</th><th>المسار</th><th>السؤال</th><th>المقتطف</th><th>الإجراء</th></tr></thead><tbody>${identityBlocks
              .map(
                (b) =>
                  `<tr><td dir="ltr" style="white-space:nowrap">${escapeHtml(fmtWhenSeconds(b.created_at))}</td><td dir="ltr">${escapeHtml(b.model || "")}</td><td>${escapeHtml(b.surface || "")}</td><td>${escapeHtml((b.question || "").slice(0, 90))}</td><td>${escapeHtml((b.snippet || "").slice(0, 120))}</td><td>${escapeHtml(b.action === "regenerated" ? "اتعادت صياغته" : "اتستبدل برد ثابت")}</td></tr>`
              )
              .join("")}</tbody></table></div>`
          : `<p class="small muted" style="margin:0">مفيش محاولات مسجلة لحد الآن.</p>`
      }
    </div>
  </div>`;

  const rateCard = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>سعر الدولار الداخلي</h2><span class="badge">1$ = ${egpRate()} ج.م</span></div>
    <p class="small">المحاسبة الداخلية بالدولار، والرصيد والفاتورة بالجنيه. السعر ده هو اللي بيحوّل تكلفة المزوّد (بالدولار) للجنيه اللي بيتخصم من رصيد المستخدم.</p>
    <form method="post" action="/admin/settings/rate" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap">
      <div><label>جنيه لكل دولار</label><input name="rate" value="${egpRate()}" inputmode="decimal" style="width:130px"></div>
      <button class="btn btn-primary" type="submit">حفظ السعر</button>
    </form>
    <p class="small muted" style="margin-top:8px">الافتراضي ${DEFAULT_EGP_PER_USD} ج.م للدولار. تغييره بيأثر على التحويل وقت الطلب وعلى عرض الأرصدة بعد الحفظ.</p>
  </div>`;

  const freeCapCard = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>سقف الموديل المجاني</h2><span class="badge">${freeCap} طلب / يوم</span></div>
    <p class="small">أقصى عدد طلبات في اليوم لكل مستخدم على أي موديل مجاني. لما يخلص، الرد بيبقى 429 برسالة إنه وصل للسقف اليومي.</p>
    <form method="post" action="/admin/settings/grace-days" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px">
      <label style="flex:1;min-width:220px">فترة السماح قبل الحذف النهائي
        <input name="days" value="${escapeHtml(String(graceDays))}" inputmode="numeric" dir="ltr" style="width:90px">
        <span class="small muted">يوم — الحساب بيتقفل فورًا وبيتمسح بعد المدة دي، وتقدر ترجّعه في أي وقت.</span>
      </label>
      <button type="submit">حفظ المدة</button>
    </form>
    <form method="post" action="/admin/settings/freecap" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap">
      <div><label>طلبات في اليوم لكل مستخدم</label><input name="cap" value="${freeCap}" inputmode="numeric" style="width:160px"></div>
      <button class="btn btn-primary" type="submit">حفظ السقف</button>
    </form>
  </div>`;

  const assistantCard = assistant
    ? `<div class="card" style="margin-bottom:14px">
        <div class="sec-title" style="display:flex;align-items:center;gap:10px"><img class="help-ava" src="${SOLINA_AVATAR}" alt=""><h2>سولينا — مساعدة المنصة</h2><span class="small muted">الموديل اللي بيرد على أسئلة الزوار والمستخدمين</span></div>
        <p class="small">سولينا بتشتغل على موديلات مجانية بس، وبعدها Nova — السلسلة دي ثابتة في كود المساعد ومش بتتغير من اللوحة، ومفيش أي موديل مدفوع فيها.</p>
        <p class="small">السلسلة الحالية: ${assistant.chain && assistant.chain.length
          ? assistant.chain
              .map((c) => `<span class="mono" dir="ltr">${escapeHtml(c.provider)} · ${escapeHtml(c.model)}</span> <span class="badge ${c.source === "free" ? "ok" : "warn"}">${c.source === "free" ? "مجاني" : "Nova"}</span>`)
              .join(" ← ")
          : '<span class="muted">مفيش مزوّد جاهز</span>'}</p>
      </div>`
    : "";

  // ---------- الإشعارات ----------
  const KIND_LABELS = { topup: "شحن رصيد", reject: "رفض", approval: "موافقة", free: "إشعار حر" };
  const nf = notifForm || {};
  const kindLabel = (k) => KIND_LABELS[k] || KIND_LABELS.free;
  const notifCompose = `<div class="card" style="margin-bottom:14px">
    <div class="sec-title"><h2>إرسال إشعار</h2><span class="small muted">لكل المستخدمين أو لمستخدم واحد — بمعاينة قبل الإرسال</span></div>
    <form method="post" action="/admin/notifications/preview" id="nform">
      <div class="row" style="gap:10px;flex-wrap:wrap">
        <div style="flex:1 1 230px"><label>المستلم</label>
          <select name="target">
            <option value="all"${(nf.target || "all") === "all" ? " selected" : ""}>كل المستخدمين (${users.length})</option>
            ${users
              .map(
                (u) =>
                  `<option value="${escapeHtml(u.id)}"${nf.target === u.id ? " selected" : ""}>${escapeHtml(u.email)}${u.name ? " — " + escapeHtml(u.name) : ""}</option>`
              )
              .join("")}
          </select>
        </div>
        <div style="flex:0 1 200px"><label>النوع</label>
          <select name="kind" id="nkind">
            ${["topup", "approval", "reject", "free"]
              .map((k) => `<option value="${k}"${(nf.kind || "free") === k ? " selected" : ""}>${kindLabel(k)}</option>`)
              .join("")}
          </select>
        </div>
      </div>
      <label>العنوان</label>
      <input name="title" maxlength="120" value="${escapeHtml(nf.title || "")}" placeholder="مثال: تم شحن رصيدك" required>
      <label>النص</label>
      <textarea name="body" rows="4" placeholder="نص الإشعار اللي هيوصله">${escapeHtml(nf.body || "")}</textarea>
      <label>رابط (اختياري)</label>
      <input name="link" value="${escapeHtml(nf.link || "")}" placeholder="/billing" dir="ltr" style="text-align:left">
      <p class="small muted" style="margin:6px 0 0">لو سيبته فاضي: «شحن رصيد» و«رفض» بيروحوا على <code dir="ltr">/billing</code>، و«موافقة»/«إشعار» بيفتحوا اللوحة بس من غير تنقّل.</p>
      <div style="margin-top:14px"><button class="btn btn-primary" type="submit">معاينة</button></div>
    </form>
    <script>
    (function(){
      var t={topup:{title:"تم شحن رصيدك",body:"رصيدك اتزود في محفظة سولي. تقدر تشوف الرصيد والاستخدام من لوحتك."},
             approval:{title:"طلبك اتوافق عليه",body:"الطلب اللي بعتّه اتوافق عليه والرصيد بقى في محفظتك."},
             free:{title:"",body:""}};
      var k=document.getElementById("nkind"),ti=document.querySelector("#nform input[name=title]"),bo=document.querySelector("#nform textarea[name=body]"),ln=document.querySelector("#nform input[name=link]");
      var lk={topup:"/billing",reject:"/billing",approval:"",free:""};
      if(!k)return;
      k.addEventListener("change",function(){
        var v=t[k.value]||{title:"",body:""};
        if(!ti.value.trim())ti.value=v.title;
        if(!bo.value.trim())bo.value=v.body;
        if(ln && !ln.value.trim())ln.value=lk[k.value]||"";
      });
    })();
    </script>
  </div>`;

  const notifPreviewCard = !notifPreview
    ? ""
    : `<div class="card" style="margin-bottom:14px">
        <div class="sec-title"><h2>معاينة الإشعار</h2><span class="badge">${escapeHtml(kindLabel(notifPreview.kind))}</span></div>
        <p class="small muted">كده هيظهر ${notifPreview.target === "all" ? "لكل المستخدمين" : "للمستخدم " + escapeHtml(notifPreview.targetEmail || "")} بعد الإرسال:</p>
        <div style="border:1px solid var(--line);border-radius:14px;background:var(--bg2);padding:14px 16px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="badge">${escapeHtml(kindLabel(notifPreview.kind))}</span>
            <b style="font-size:15px">${escapeHtml(notifPreview.title)}</b>
          </div>
          ${notifPreview.body ? `<div style="font-size:13px;color:var(--muted);margin-top:6px;line-height:1.7">${escapeHtml(notifPreview.body)}</div>` : ""}
          ${notifPreview.link ? `<div style="margin-top:8px;font-size:13.5px;font-weight:700;color:var(--accent);direction:ltr;unicode-bidi:isolate;text-align:right">${escapeHtml(notifPreview.link)}</div>` : ""}
        </div>
        <form method="post" action="/admin/notifications/send" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
          <input type="hidden" name="target" value="${escapeHtml(notifPreview.target)}">
          <input type="hidden" name="kind" value="${escapeHtml(notifPreview.kind)}">
          <input type="hidden" name="title" value="${escapeHtml(notifPreview.title)}">
          <input type="hidden" name="body" value="${escapeHtml(notifPreview.body)}">
          <input type="hidden" name="link" value="${escapeHtml(notifPreview.link)}">
          <button class="btn btn-primary" type="submit">إرسال الآن</button>
          <a class="btn" href="/admin/notifications">رجوع للتعديل</a>
        </form>
      </div>`;

  const notifRecent = `<div class="card">
    <div class="sec-title"><h2>آخر الإشعارات المرسلة</h2><span class="small muted">${notifList.length}</span></div>
    ${
      notifList.length
        ? `<table>
            <thead><tr><th>العنوان</th><th>النوع</th><th>المستلم</th><th>التاريخ</th><th>الحالة</th></tr></thead>
            <tbody>${notifList
              .map(
                (n) => `<tr>
                  <td><b>${escapeHtml(n.title)}</b></td>
                  <td><span class="badge">${escapeHtml(kindLabel(n.kind))}</span></td>
                  <td class="small mono">${escapeHtml(n.email || "—")}</td>
                  <td class="small mono" style="white-space:nowrap">${escapeHtml(fmtWhen(n.created_at).slice(5))}</td>
                  <td style="white-space:nowrap">${n.read_at ? '<span class="badge" style="white-space:nowrap">مقروء</span>' : '<span class="badge ok" style="white-space:nowrap">غير مقروء</span>'}</td>
                </tr>`
              )
              .join("")}</tbody>
          </table>`
        : '<p class="small muted center" style="margin:18px 0">مفيش إشعارات مرسلة لسه.</p>'
    }
  </div>`;

  const H = (t, note = "") => `<div class="sec-title"><h1 style="margin:0">${t}</h1><span class="muted small">${note}</span></div>`;

  const PAGES = {
    overview: `${H("نظرة عامة", escapeHtml(admin.email))}${statsGrid}${chartCard}`,
    users: `${H("المستخدمون", "الرصيد بالجنيه — الحد اليومي ٠ = بدون حد")}${usersCard}`,
    user: `${H("المستخدم", escapeHtml(target ? target.email : ""))}${targetCard}`,
    models: `${H("الموديلات", "الأسعار بالجنيه المصري لكل مليون توكن")}${(() => {
      const un = models.filter((m) => !isPriced(m));
      if (!un.length) return "";
      return `<div class="flash err">${un.length} موديل لسه من غير سعر بيع: ${un.map((m) => escapeHtml(m.name)).join("، ")} — النداء شغال عادي، والخصم بيتحسب بتكلفة المزوّد لحد ما تحدد سعر البيع.</div>`;
    })()}${modelsCard}`,
    providers: `${H("المزوّدون", "المفاتيح متشفّرة ومش بتظهر تاني بعد الحفظ")}${providersCard}`,
    topups: `${H("طلبات الشحن", `${pending.length} منتظر`)}${topupsCard}`,
    usage: `${H("الاستخدامات", "آخر ٦٠ طلب")}${usageFilters}<div class="card">${logCard.replace(/^<div class="card"[^>]*>/, "").replace(/<\/div>$/, "")}</div>`,
    codes: `${H("الأكواد", "")}${signupCard}${invitesCard}`,
    settings: `${H("الإعدادات", "")}${googleCard}${freeCapCard}${identityCard}${payCard}${mailerCard}${rateCard}${assistantCard}${schemaCard}${cleanupCard}`,
    backups: `${H("النسخ الاحتياطية", "نسخة يومية من كل الجداول")}${backupsCard}`,
    notifications: `${H("الإشعارات", "لكل المستخدمين أو لمستخدم واحد")}${notifPreviewCard}${notifCompose}${notifRecent}`,
  };

  const mailerWarn = mailer && !mailer.ready
    ? `<div class="flash err">البريد مش متوصل: مفيش <span class="mono">RESEND_API_KEY</span> على السيرفر، فأكواد تأكيد البريد والاستعادة مش بتتبعت.</div>`
    : "";
  const body = `${mailerWarn}${flash}${newInvite ? `<div class="flash ok">كود دعوة جديد: <span class="mono" style="font-size:16px">${escapeHtml(newInvite)}</span></div>` : ""}${PAGES[section] || PAGES.overview}`;
  return adminShell({ title: "لوحة التحكم", admin, active: section === "user" ? "users" : section, body: ADMIN_CSS + body });
}

