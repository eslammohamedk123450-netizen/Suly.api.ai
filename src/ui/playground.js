// صفحة تجربة النماذج: شات مباشر على البوابة بمفتاح المستخدم، والتكلفة بالجنيه المصري.
import { shell } from "./layout.js";
import { escapeHtml } from "../lib/http.js";
import { fmtEgp, fmtEgpR } from "../lib/money.js";
import { MD_JS, MD_CSS } from "../lib/markdown.js";

const STYLE = `<style>
.pg-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.pg-side{display:grid;gap:16px}
.pg-chat{padding:0;overflow:hidden}
.pg-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 20px;border-bottom:1px solid var(--line)}
.pg-head h2{margin:0;font-size:17px}
.pg-head p{margin:4px 0 0}
.pg-thread{display:flex;flex-direction:column;gap:12px;padding:18px 20px;height:min(56vh,520px);min-height:300px;overflow-y:auto}
.pg-msg{display:flex;flex-direction:column;gap:6px}
.pg-msg.me{align-items:flex-end}
.pg-msg.bot{align-items:flex-start}
.pg-msg.me .pg-bubble{margin-inline-start:auto}
.pg-msg.bot .pg-bubble,.pg-msg.bot .pg-err{margin-inline-end:auto}
.pg-bubble{max-width:86%;padding:10px 14px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.04);white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:1.75}
.pg-msg.me .pg-bubble{background:linear-gradient(135deg,rgba(124,92,255,.92),rgba(91,124,255,.92));border-color:transparent;color:#fff}
.pg-meta{font-size:12px;color:var(--muted);display:flex;gap:8px;flex-wrap:wrap;padding:0 4px}
.pg-meta b{color:#CFC6FF;font-weight:600;font-variant-numeric:tabular-nums}
.pg-err{max-width:86%;padding:10px 14px;border-radius:12px;border:1px solid rgba(248,113,113,.32);background:rgba(248,113,113,.10);color:#FFD5D5;font-size:13.5px;white-space:pre-wrap;overflow-wrap:anywhere}
.pg-err a{color:#FECACA;text-decoration:underline}
.pg-empty{color:var(--muted);font-size:14px;text-align:center;margin:auto 0;padding:18px}
.pg-dots span{display:inline-block;width:6px;height:6px;margin-inline-start:4px;border-radius:50%;background:var(--muted);animation:pgblink 1.1s infinite}
.pg-dots span:nth-child(2){animation-delay:.18s}
.pg-dots span:nth-child(3){animation-delay:.36s}
@keyframes pgblink{0%,80%,100%{opacity:.25}40%{opacity:1}}
.pg-composer{display:flex;gap:10px;align-items:flex-end;padding:14px 20px;border-top:1px solid var(--line);background:rgba(7,11,22,.45)}
.pg-composer textarea{min-height:54px;max-height:160px;resize:vertical;line-height:1.6}
.pg-composer .btn{flex:0 0 auto;height:44px}
.pg-disclaim{margin:10px 20px 0;padding:9px 12px;border-radius:10px;font-size:12.5px;line-height:1.6;color:var(--muted);border:1px solid rgba(148,163,184,.35);background:rgba(148,163,184,.10)}
.pg-note{padding:0 20px 14px;font-size:12.5px;color:var(--muted)}
.pg-note b{color:var(--text);font-variant-numeric:tabular-nums}
.pg-chips{display:flex;gap:8px;overflow-x:auto;padding:12px 20px 4px;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
.pg-chip{white-space:nowrap;font:inherit;font-size:13.5px;font-weight:700;padding:8px 14px;border-radius:999px;
  border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--muted);cursor:pointer}
.pg-chip:hover{border-color:rgba(124,92,255,.5);color:var(--text)}
.pg-chip.on{background:linear-gradient(135deg,rgba(124,92,255,.92),rgba(91,124,255,.92));border-color:transparent;color:#fff}
.pg-chip small{font-weight:500;opacity:.75;margin-inline-start:6px}
.pg-priceline{padding:2px 20px 0;font-size:12.5px;color:var(--muted);line-height:1.8}
.pg-priceline b{color:var(--text);font-variant-numeric:tabular-nums}
.pg-warn{margin:8px 20px 0;padding:9px 12px;border-radius:10px;font-size:12.5px;border:1px solid rgba(251,191,36,.3);background:rgba(251,191,36,.10);color:#FDE68A}
@media(max-width:640px){.pg-chips{padding:12px 14px 4px}.pg-priceline{padding:2px 14px 0}.pg-warn{margin:8px 14px 0}.pg-disclaim{margin:10px 14px 0}}
.pg-side h2{font-size:15px;margin:0 0 10px}
.pg-price{font-size:12.5px;color:var(--muted);margin-top:10px;line-height:1.9}
.pg-price b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}
.pg-warn{margin-top:10px;padding:9px 12px;border-radius:10px;font-size:12.5px;border:1px solid rgba(251,191,36,.3);background:rgba(251,191,36,.10);color:#FDE68A}
.pg-balance .value{font-size:24px;font-weight:800;letter-spacing:-.4px;font-variant-numeric:tabular-nums}
.pg-balance .label{color:var(--muted);font-size:12.5px;margin-bottom:4px}
.pg-balance .hint{color:var(--muted);font-size:12px;margin-top:6px}
@media(max-width:980px){
  .pg-grid{grid-template-columns:1fr}
  .pg-side{order:2;grid-template-columns:1fr 1fr}
  .pg-thread{height:min(52vh,460px)}
}
@media(max-width:640px){
  .pg-side{grid-template-columns:1fr;gap:12px}
  .pg-side .card{padding:15px 16px}
  .pg-balance .value{font-size:21px}
  .pg-thread{padding:14px;height:min(50vh,420px);min-height:260px}
  .pg-head{padding:14px}
  .pg-composer{padding:12px 14px;flex-wrap:wrap}
  .pg-composer .btn{width:100%}
  .pg-bubble,.pg-err{max-width:94%}
}
.pg-bubble.md{white-space:normal;width:100%}
${MD_CSS}
</style>`;

export function playgroundPage({ user, models = [], rate, hasKey = false, todaySpend = 0, balanceEgp = "" }) {
  const modelOptions = models
    .map(
      (m, i) =>
        `<option value="${escapeHtml(m.name)}"${i === 0 ? " selected" : ""}>${escapeHtml(m.label || m.name)} — ${escapeHtml(m.name)}</option>`
    )
    .join("");

  const modelsData = JSON.stringify(
    models.map((m) => ({
      name: m.name,
      label: m.label || m.name,
      priced: Boolean(m.priced),
      freeNow: Boolean(m.freeNow),
      freeLabel: m.freeLabel || "",
      priceIn: m.priceInEgp || "",
      priceOut: m.priceOutEgp || "",
    }))
  ).replace(/</g, "\\u003c");

  const capLine =
    user.daily_cap_micros > 0
      ? `<div class="hint">استهلاك النهارده ${escapeHtml(fmtEgpR(todaySpend, rate))} من حد ${escapeHtml(fmtEgpR(user.daily_cap_micros, rate))}.</div>`
      : `<div class="hint">استهلاك النهارده ${escapeHtml(fmtEgpR(todaySpend, rate))}.</div>`;

  const noKeyBanner = hasKey
    ? ""
    : `<div class="flash err">محتاج مفتاح API عشان تجرب من هنا. <a href="/keys">اعمل مفتاح</a> الأول، وبعدها ارجع للصفحة دي.</div>`;

  const body = `
  ${STYLE}
  <div class="sec-title"><h1 style="margin:0">تجربة النماذج</h1><span class="muted small">شات مباشر على البوابة — كل الأسعار بالجنيه المصري</span></div>
  ${noKeyBanner}
  <div class="pg-grid">
    <section class="card pg-chat" id="pg-chat" data-has-key="${hasKey ? "1" : "0"}">
      <div class="pg-head">
        <div>
          <h2>محادثة جديدة</h2>
          <p class="small muted">المحادثة دي بتفضل في الصفحة بس — مش بتتحفظ ولا بتتسجل في حسابك.</p>
        </div>
        <button class="btn btn-sm" id="pg-reset" type="button">مسح المحادثة</button>
      </div>
      <div class="pg-chips" id="pg-chips"></div>
      <div class="pg-priceline" id="pg-price"></div>
      <div class="pg-warn" id="pg-warn" hidden></div>
      <div class="pg-disclaim">المخرجات دي ناتجة عن نماذج لغوية، وقابلة للخطأ. راجعها بنفسك قبل ما تعتمد عليها.</div>
      <div class="pg-thread" id="pg-thread">
        <div class="pg-empty" id="pg-empty">اكتب أول رسالة تحت عشان تبدأ التجربة.</div>
      </div>
      <form class="pg-composer" id="pg-form" autocomplete="off">
        <textarea id="pg-input" rows="2" placeholder="اكتب رسالتك هنا… Enter للإرسال، وShift+Enter لسطر جديد" ${hasKey ? "" : "disabled"}></textarea>
        <button class="btn btn-primary" id="pg-send" type="submit" ${hasKey ? "" : "disabled"}>إرسال</button>
      </form>
      <div class="pg-note" id="pg-note">الرصيد <b id="pg-balance">${escapeHtml(balanceEgp || fmtEgpR(user.balance_micros, rate))}</b> · استهلاك النهارده ${escapeHtml(fmtEgpR(todaySpend, rate))}${user.daily_cap_micros > 0 ? ` من حد ${escapeHtml(fmtEgpR(user.daily_cap_micros, rate))}` : ""} · كل رد بيتحسب بتوكنزه وتكلفته تحت الرد.</div>
    </section>

  </div>
  <script type="application/json" id="pg-models-data">${modelsData}</script>
  <script>
  (function () {
    ${MD_JS}
    var chat = document.getElementById("pg-chat");
    var form = document.getElementById("pg-form");
    var input = document.getElementById("pg-input");
    var sendBtn = document.getElementById("pg-send");
    var thread = document.getElementById("pg-thread");
    var empty = document.getElementById("pg-empty");
    var chipsEl = document.getElementById("pg-chips");
    var selectedModel = "";
    var priceBox = document.getElementById("pg-price");
    var warnBox = document.getElementById("pg-warn");
    var balanceEl = document.getElementById("pg-balance");
    var resetBtn = document.getElementById("pg-reset");
    var MODELS = [];
    try { MODELS = JSON.parse(document.getElementById("pg-models-data").textContent || "[]"); } catch (e) { MODELS = []; }
    var history = [];
    var busy = false;
    var hasKey = chat.getAttribute("data-has-key") === "1";

    function modelInfo(name) {
      for (var i = 0; i < MODELS.length; i++) { if (MODELS[i].name === name) return MODELS[i]; }
      return null;
    }
    function make(tag, cls, text) {
      var d = document.createElement(tag);
      if (cls) d.className = cls;
      if (text !== undefined && text !== null) d.textContent = text;
      return d;
    }
    function clearEmpty() { if (empty && empty.parentNode) empty.parentNode.removeChild(empty); }
    function toBottom() { thread.scrollTop = thread.scrollHeight; }

    function addUser(text) {
      clearEmpty();
      var row = make("div", "pg-msg me");
      row.appendChild(make("div", "pg-bubble", text));
      thread.appendChild(row);
      toBottom();
    }
    function addAnswer(text, meta) {
      var row = make("div", "pg-msg bot");
      var bub = make("div", "pg-bubble md");
      bub.innerHTML = mdToHtml(text);
      row.appendChild(bub);
      if (meta) row.appendChild(meta);
      thread.appendChild(row);
      toBottom();
    }
    function addPending() {
      clearEmpty();
      var row = make("div", "pg-msg bot");
      var b = make("div", "pg-bubble");
      var dots = make("span", "pg-dots");
      dots.appendChild(make("span"));
      dots.appendChild(make("span"));
      dots.appendChild(make("span"));
      b.appendChild(dots);
      row.appendChild(b);
      thread.appendChild(row);
      toBottom();
      return row;
    }
    function addError(text, code) {
      var row = make("div", "pg-msg bot");
      var box = make("div", "pg-err", text);
      if (code === "no_api_key" || code === "insufficient_balance") {
        var a = document.createElement("a");
        a.href = code === "no_api_key" ? "/keys" : "/dashboard";
        a.textContent = code === "no_api_key" ? "اعمل مفتاح" : "شوف رصيدك";
        var linkRow = document.createElement("div");
        linkRow.style.marginTop = "6px";
        linkRow.appendChild(a);
        box.appendChild(linkRow);
      }
      row.appendChild(box);
      thread.appendChild(row);
      toBottom();
    }
    function renderChips() {
      chipsEl.textContent = "";
      if (!MODELS.length) {
        chipsEl.appendChild(make("span", "small muted", "مفيش موديلات متاحة دلوقتي."));
        return;
      }
      if (!selectedModel) selectedModel = MODELS[0].name;
      for (var i = 0; i < MODELS.length; i++) {
        (function (m) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "pg-chip" + (m.name === selectedModel ? " on" : "");
          b.setAttribute("data-id", m.name);
          b.appendChild(document.createTextNode(m.label || m.name));
          if (m.freeNow) b.appendChild(make("small", null, "مجاني"));
          b.addEventListener("click", function () {
            if (busy || m.name === selectedModel) return;
            selectedModel = m.name;
            renderChips(); renderPrice();
            resetThread("اختار " + (m.label || m.name) + " واكتب أول رسالة.");
          });
          chipsEl.appendChild(b);
        })(MODELS[i]);
      }
    }
    function resetThread(placeholder) {
      history = [];
      thread.textContent = "";
      var e2 = make("div", "pg-empty", placeholder || "اكتب رسالة جديدة عشان تبدأ.");
      e2.id = "pg-empty";
      empty = e2;
      thread.appendChild(e2);
    }
    function renderPrice() {
      var m = modelInfo(selectedModel);
      priceBox.textContent = "";
      if (!m) { warnBox.hidden = true; return; }
      if (m.freeNow) {
        warnBox.hidden = false;
        warnBox.textContent = "الموديل ده مجاني دلوقتي — الطلبات بتتخصم بصفر.";
        var f1 = make("div", null, "بعد كده — داخلة: ");
        f1.appendChild(make("b", null, m.priceIn || "-"));
        f1.appendChild(document.createTextNode(" لكل مليون توكن"));
        var f2 = make("div", null, "خارجة: ");
        f2.appendChild(make("b", null, m.priceOut || "-"));
        f2.appendChild(document.createTextNode(" لكل مليون توكن"));
        priceBox.appendChild(f1);
        priceBox.appendChild(f2);
        return;
      }
      if (!m.priced) {
        warnBox.hidden = false;
        warnBox.textContent = "الموديل ده لسه مفيش له سعر متحدد، فالتكلفة هتتسجل صفر لحد ما يتحدد السعر.";
        return;
      }
      warnBox.hidden = true;
      var l1 = make("div", null, "داخلة: ");
      l1.appendChild(make("b", null, m.priceIn));
      l1.appendChild(document.createTextNode(" لكل مليون توكن"));
      var l2 = make("div", null, "خارجة: ");
      l2.appendChild(make("b", null, m.priceOut));
      l2.appendChild(document.createTextNode(" لكل مليون توكن"));
      priceBox.appendChild(l1);
      priceBox.appendChild(l2);
    }
    function setBusy(v) {
      busy = v;
      sendBtn.disabled = v || !hasKey;
      input.disabled = v || !hasKey;
      sendBtn.textContent = v ? "بيشتغل…" : "إرسال";
    }
    function send() {
      if (busy || !hasKey) return;
      var text = input.value.trim();
      if (!text) return;
      var model = selectedModel;
      var m = modelInfo(model);
      input.value = "";
      addUser(text);
      history.push({ role: "user", content: text });
      setBusy(true);
      var pending = addPending();

      fetch("/playground/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: model, messages: history })
      })
        .then(function (res) {
          return res.json().catch(function () {
            return { error: { message: "رد غير مفهوم من السيرفر (" + res.status + ")." } };
          }).then(function (data) { return { status: res.status, data: data }; });
        })
        .then(function (out) {
          if (pending.parentNode) pending.parentNode.removeChild(pending);
          var data = out.data || {};
          var choices = data.choices;
          if (out.status !== 200 || !choices || !choices.length) {
            history.pop();
            var err = data.error || {};
            addError(err.message || "حصل خطأ غير متوقع. جرّب تاني.", err.code);
            return;
          }
          var answer = (choices[0].message && choices[0].message.content) || "";
          history.push({ role: "assistant", content: answer });
          var u = data.usage || {};
          var pg = data.playground || {};
          var meta = make("div", "pg-meta");
          meta.appendChild(make("span", null, "توكنز داخلة: "));
          meta.appendChild(make("b", null, String(u.prompt_tokens || 0)));
          meta.appendChild(make("span", null, "· خارجة: "));
          meta.appendChild(make("b", null, String(u.completion_tokens || 0)));
          meta.appendChild(make("span", null, "· التكلفة: "));
          meta.appendChild(make("b", null, pg.unpriced ? "السعر لسه متحددش" : (pg.cost_egp || "0.00 ج.م")));
          addAnswer(answer, meta);
          if (pg.balance_egp) balanceEl.textContent = pg.balance_egp;
        })
        .catch(function () {
          if (pending.parentNode) pending.parentNode.removeChild(pending);
          history.pop();
          addError("مش قادرين نوصل للسيرفر. اتأكد من الاتصال وجرّب تاني.", "network");
        })
        .then(function () {
          setBusy(false);
          if (!input.disabled) input.focus();
        });
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); send(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    });
    renderChips();
    resetBtn.addEventListener("click", function () {
      if (busy) return;
      history = [];
      thread.textContent = "";
      var e2 = make("div", "pg-empty", "المحادثة اتمسحت. اكتب رسالة جديدة عشان تبدأ.");
      e2.id = "pg-empty";
      empty = e2;
      thread.appendChild(e2);
      input.value = "";
      if (!input.disabled) input.focus();
    });

    renderPrice();
  })();
  </script>`;

  return shell({ title: "تجربة النماذج", user, active: "playground", body });
}
