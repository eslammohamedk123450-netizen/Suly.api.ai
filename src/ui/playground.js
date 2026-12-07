// صفحة التجربة: مفتاح المستخدم + قائمة النماذج من /v1/models + شات متدفق + كود جاهز للنسخ.
import { shell } from "./layout.js";
import { escapeHtml } from "../lib/http.js";
import { fmtEgpR } from "../lib/money.js";
import { MD_JS, MD_CSS } from "../lib/markdown.js";

const STYLE = `<style>
.pg-keycard{margin-bottom:14px}
.pg-keyrow{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end}
.pg-keyfield{display:flex;gap:8px;align-items:center}
.pg-keyfield input{flex:1 1 auto;min-width:0;direction:ltr;text-align:left;font-family:ui-monospace,Menlo,monospace;font-size:13.5px}
.pg-keystate{flex:1 1 210px;font-size:12.5px;color:var(--muted);line-height:1.9}
.pg-keystate.ok{color:var(--ok)}
.pg-keystate.bad{color:#FCA5A5}
.pg-keystate.warn{color:var(--warn)}
.pg-grid{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start}
.pg-side{display:grid;gap:16px}
.pg-list{display:flex;flex-direction:column;gap:6px;max-height:min(46vh,380px);overflow-y:auto;margin-top:10px}
.pg-mrow{display:flex;flex-direction:column;gap:2px;text-align:start;padding:9px 11px;border-radius:10px;
  border:1px solid var(--line);background:var(--bg2);cursor:pointer;font:inherit}
.pg-mrow:hover{border-color:var(--accent-line);background:var(--panel2)}
.pg-mrow.on{border-color:var(--accent);background:var(--accent-soft)}
.pg-mrow b{font-size:13.5px;color:var(--text);font-weight:700}
.pg-mrow small{direction:ltr;text-align:left;font-family:ui-monospace,Menlo,monospace;font-size:11px;color:var(--muted)}
.pg-mrow span{font-size:11px;color:var(--muted)}
.pg-chat{padding:0;overflow:hidden}
.pg-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 20px;border-bottom:1px solid var(--line)}
.pg-head h2{margin:0;font-size:17px}
.pg-head p{margin:4px 0 0}
.pg-thread{display:flex;flex-direction:column;gap:12px;padding:18px 20px;height:min(48vh,460px);min-height:280px;overflow-y:auto}
.pg-msg{display:flex;flex-direction:column;gap:6px}
.pg-msg.me{align-items:flex-end}
.pg-msg.bot{align-items:flex-start}
.pg-bubble{max-width:86%;padding:10px 14px;border-radius:14px;border:1px solid var(--line);background:var(--panel2);white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:1.75}
.pg-msg.me .pg-bubble{background:linear-gradient(135deg,rgba(124,92,255,.92),rgba(91,124,255,.92));border-color:transparent;color:#fff}
.pg-bubble.md{white-space:normal;width:100%}
.pg-meta{font-size:12px;color:var(--muted);display:flex;gap:8px;flex-wrap:wrap;padding:0 4px}
.pg-meta b{color:var(--accent);font-weight:600;font-variant-numeric:tabular-nums}
.pg-err{max-width:86%;padding:10px 14px;border-radius:12px;border:1px solid rgba(248,113,113,.32);background:rgba(214,69,69,.08);color:var(--bad);font-size:13.5px;white-space:pre-wrap;overflow-wrap:anywhere}
.pg-empty{color:var(--muted);font-size:14px;text-align:center;margin:auto 0;padding:18px}
.pg-dots span{display:inline-block;width:6px;height:6px;margin-inline-start:4px;border-radius:50%;background:var(--muted);animation:pgblink 1.1s infinite}
.pg-dots span:nth-child(2){animation-delay:.18s}
.pg-dots span:nth-child(3){animation-delay:.36s}
@keyframes pgblink{0%,80%,100%{opacity:.25}40%{opacity:1}}
.pg-composer{display:flex;gap:10px;align-items:flex-end;padding:14px 20px;border-top:1px solid var(--line);background:rgba(7,11,22,.45)}
.pg-composer textarea{min-height:54px;max-height:160px;resize:vertical;line-height:1.6}
.pg-composer .btn{flex:0 0 auto;height:44px}
.pg-note{padding:0 20px 14px;font-size:12.5px;color:var(--muted)}
.pg-side h2{font-size:15px;margin:0 0 10px}
.pg-tabs{display:flex;gap:6px}
.pg-tabs button{height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--line2);background:var(--bg2);color:var(--muted);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}
.pg-tabs button.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.pg-code{margin:10px 0;padding:12px;border-radius:11px;border:1px solid var(--line);background:#0B1020;color:#D7E0FF;
  font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:1.7;overflow-x:auto;white-space:pre;text-align:left;direction:ltr}
.pg-snipcard{margin-top:16px}
@media(max-width:980px){
  .pg-grid{grid-template-columns:1fr}
  .pg-side{order:1;grid-template-columns:1fr}
  .pg-chat{order:2}
  .pg-list{max-height:none}
  .pg-thread{height:min(46vh,420px)}
}
@media(max-width:640px){
  .pg-side .card{padding:15px 16px}
  .pg-thread{padding:14px;height:min(44vh,380px);min-height:240px}
  .pg-head{padding:14px}
  .pg-composer{padding:12px 14px;flex-wrap:wrap}
  .pg-composer .btn{width:100%}
  .pg-bubble,.pg-err{max-width:94%}
  .pg-keystate{flex:1 1 100%}
}
${MD_CSS}
</style>`;

const CLIENT = String.raw`
(function () {
  var KEYSTORE = "suly-pg-key", MODELSTORE = "suly-pg-model"; // في sessionStorage بس — المفتاح مبيتخزنش على القرص
  var keyEl = document.getElementById("pg-key");
  var eye = document.getElementById("pg-eye");
  var stateEl = document.getElementById("pg-keystate");
  var searchEl = document.getElementById("pg-search");
  var listEl = document.getElementById("pg-list");
  var thread = document.getElementById("pg-thread");
  var form = document.getElementById("pg-form");
  var input = document.getElementById("pg-input");
  var sendBtn = document.getElementById("pg-send");
  var nameEl = document.getElementById("pg-modelname");
  var metaEl = document.getElementById("pg-modelmeta");
  var noteEl = document.getElementById("pg-note");
  var codeEl = document.getElementById("pg-code");
  var copyBtn = document.getElementById("pg-copy");
  var resetBtn = document.getElementById("pg-reset");
  var tabBtns = document.querySelectorAll("[data-lang]");
  var LABELS = {};
  try { LABELS = JSON.parse(document.getElementById("pg-models-data").textContent || "{}"); } catch (e) { LABELS = {}; }

  var models = [], selected = null, history = [], lastRun = null, lang = "curl", busy = false;

  function el(tag, cls, txt) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (txt !== null && txt !== undefined) d.textContent = txt;
    return d;
  }
  function setState(txt, kind) {
    stateEl.textContent = txt;
    stateEl.className = "pg-keystate" + (kind ? " " + kind : "");
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n.toFixed(2) : "-"; }
  function labelOf(id) { return (LABELS[id] && LABELS[id].label) || id; }
  function getKey() { return (keyEl.value || "").trim(); }

  var lastLoadedKey = "";
  function loadModels() {
    var key = getKey();
    if (!key) {
      setState("الصق مفتاحك عشان نحمّل النماذج.", "warn");
      models = []; selected = null; renderList(); setModel(null);
      return;
    }
    lastLoadedKey = key;
    try { sessionStorage.setItem(KEYSTORE, key); } catch (e) {}
    setState("بنحمّل النماذج…", "");
    fetch("/v1/models", { headers: { authorization: "Bearer " + key } })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (out) {
        if (!out.ok) {
          var msg = (out.j && out.j.error && out.j.error.message) || "المفتاح مش شغال.";
          setState(msg, "bad");
          models = []; selected = null; renderList(); setModel(null);
          return;
        }
        models = (out.j && out.j.data) || [];
        setState("المفتاح شغال — " + models.length + " موديل متاح.", "ok");
        var saved = "";
        try { saved = sessionStorage.getItem(MODELSTORE) || ""; } catch (e) {}
        var pick = null;
        for (var i = 0; i < models.length; i++) { if (models[i].id === saved) pick = models[i].id; }
        if (!pick && models.length) pick = models[0].id;
        renderList();
        if (pick) pickModel(pick);
      })
      .catch(function () { setState("مش قادرين نوصل للسيرفر. جرّب تاني.", "bad"); });
  }

  function renderList() {
    var q = (searchEl.value || "").trim().toLowerCase();
    listEl.textContent = "";
    var shown = 0;
    for (var i = 0; i < models.length; i++) {
      var m = models[i], id = m.id || "", lab = labelOf(id);
      if (q && id.toLowerCase().indexOf(q) < 0 && lab.toLowerCase().indexOf(q) < 0) continue;
      shown++;
      var b = el("button", "pg-mrow" + (selected === id ? " on" : ""));
      b.type = "button";
      b.setAttribute("data-id", id);
      b.appendChild(el("b", null, lab));
      b.appendChild(el("small", null, id));
      var pr = m.pricing || {};
      var line = pr.free_now
        ? "مجاني دلوقتي"
        : pr.priced
          ? num(pr.input_per_million_egp) + " / " + num(pr.output_per_million_egp) + " ج.م لكل مليون توكن"
          : "السعر لسه متحددش";
      b.appendChild(el("span", null, line));
      b.addEventListener("click", function () { pickModel(this.getAttribute("data-id")); });
      listEl.appendChild(b);
    }
    if (!models.length) listEl.appendChild(el("div", "pg-empty", "محتاج مفتاح شغال الأول."));
    else if (!shown) listEl.appendChild(el("div", "pg-empty", "مفيش موديل بالاسم ده."));
  }

  function setModel(id) {
    if (!id) {
      nameEl.textContent = "اختار موديل";
      metaEl.textContent = "اختار موديل من القايمة واكتب رسالتك.";
      sendBtn.disabled = true;
      return;
    }
    nameEl.textContent = labelOf(id);
    metaEl.textContent = id;
    sendBtn.disabled = false;
  }

  function pickModel(id) {
    if (busy) return;
    selected = id;
    try { sessionStorage.setItem(MODELSTORE, id); } catch (e) {}
    setModel(id);
    renderList();
    clearThread("اكتب أول رسالة عشان تبدأ التجربة مع " + labelOf(id) + ".");
  }

  function clearThread(placeholder) {
    history = [];
    thread.textContent = "";
    thread.appendChild(el("div", "pg-empty", placeholder || "اكتب أول رسالة عشان تبدأ."));
  }

  function bubble(kind, text) {
    var emptyEl = thread.querySelector(".pg-empty");
    if (emptyEl) emptyEl.parentNode.removeChild(emptyEl);
    var wrap = el("div", "pg-msg " + kind);
    var b = el("div", "pg-bubble");
    if (text !== undefined && text !== null) b.textContent = text;
    wrap.appendChild(b);
    thread.appendChild(wrap);
    thread.scrollTop = thread.scrollHeight;
    return { wrap: wrap, bubble: b };
  }

  function addError(msg) {
    var emptyEl = thread.querySelector(".pg-empty");
    if (emptyEl) emptyEl.parentNode.removeChild(emptyEl);
    var wrap = el("div", "pg-msg bot");
    wrap.appendChild(el("div", "pg-err", msg));
    thread.appendChild(wrap);
    thread.scrollTop = thread.scrollHeight;
  }

  function snippet() {
    if (!lastRun) {
      codeEl.textContent = "لسه مفيش طلب — أول ما تبعت رسالة، الكود اللي بيشتغل هيظهر هنا.";
      return;
    }
    var url = location.origin + "/v1/chat/completions";
    var payload = { model: lastRun.model, messages: lastRun.messages, stream: true };
    if (lang === "curl") {
      codeEl.textContent = "curl " + url + " \\\n  -H \"Authorization: Bearer $SULY_API_KEY\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '" + JSON.stringify(payload) + "'";
    } else {
      codeEl.textContent = "const res = await fetch(\"" + url + "\", {\n  method: \"POST\",\n  headers: {\n    \"Authorization\": \"Bearer \" + process.env.SULY_API_KEY,\n    \"Content-Type\": \"application/json\"\n  },\n  body: JSON.stringify(" + JSON.stringify(payload, null, 2).replace(/\n/g, "\n  ") + ")\n});";
    }
  }

  function send() {
    if (busy) return;
    var text = (input.value || "").trim();
    if (!text) return;
    if (!selected) { addError("اختار موديل الأول."); return; }
    var key = getKey();
    if (!key) { addError("محتاج مفتاح API. الصقه فوق الأول."); return; }
    input.value = "";
    bubble("me", text);
    history.push({ role: "user", content: text });
    var target = bubble("bot", "");
    var dots = el("span", "pg-dots");
    dots.appendChild(el("span")); dots.appendChild(el("span")); dots.appendChild(el("span"));
    target.bubble.appendChild(dots);
    busy = true; sendBtn.disabled = true;
    var started = performance.now(), firstAt = 0, acc = "", usage = null, failed = false;
    var messages = history.slice();
    lastRun = { model: selected, messages: messages };
    snippet();

    fetch("/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({ model: selected, messages: messages, stream: true })
    }).then(function (res) {
      if (!res.ok) {
        return res.json().then(function (j) {
          var e = (j && j.error) || {};
          failed = true;
          target.wrap.parentNode.removeChild(target.wrap);
          history.pop();
          addError(e.message || "الطلب فشل (" + res.status + ").");
        }).catch(function () {
          failed = true;
          target.wrap.parentNode.removeChild(target.wrap);
          history.pop();
          addError("الطلب فشل (" + res.status + ").");
        });
      }
      var reader = res.body.getReader();
      var dec = new TextDecoder();
      var buf = "";
      function pump() {
        return reader.read().then(function (chunk) {
          if (chunk.done) return;
          buf += dec.decode(chunk.value, { stream: true });
          var idx;
          while ((idx = buf.indexOf("\n\n")) >= 0) {
            var block = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            var line = null, parts = block.split("\n");
            for (var i = 0; i < parts.length; i++) { if (parts[i].indexOf("data:") === 0) line = parts[i].slice(5).trim(); }
            if (!line || line === "[DONE]") continue;
            var j = null;
            try { j = JSON.parse(line); } catch (e) { j = null; }
            if (!j) continue;
            if (j.usage) usage = j.usage;
            var d = j.choices && j.choices[0] && j.choices[0].delta;
            if (d && typeof d.content === "string" && d.content) {
              if (!firstAt) firstAt = performance.now();
              acc += d.content;
              target.bubble.textContent = acc;
              thread.scrollTop = thread.scrollHeight;
            }
          }
          return pump();
        });
      }
      return pump().then(function () {
        if (!acc) { target.wrap.parentNode.removeChild(target.wrap); addError("مفيش رد رجع من الموديل. جرّب تاني."); history.pop(); return; }
        target.bubble.className = "pg-bubble md";
        target.bubble.innerHTML = mdToHtml(acc);
        history.push({ role: "assistant", content: acc });
        var total = performance.now() - started;
        var meta = el("div", "pg-meta");
        if (usage) {
          meta.appendChild(el("span", null, "داخل: "));
          meta.appendChild(el("b", null, String(usage.prompt_tokens || 0)));
          meta.appendChild(el("span", null, "· خارج: "));
          meta.appendChild(el("b", null, String(usage.completion_tokens || 0)));
          meta.appendChild(el("span", null, "· التكلفة: "));
          meta.appendChild(el("b", null, Number(usage.cost_egp || 0).toFixed(4) + " ج.م"));
          if (usage.balance_remaining_egp !== undefined) {
            noteEl.textContent = "الرصيد المتبقي " + Number(usage.balance_remaining_egp).toFixed(2) + " ج.م — الاستهلاك بيتخصم من رصيدك زي الـ API بالظبط.";
          }
        }
        meta.appendChild(el("span", null, "· الوقت: "));
        meta.appendChild(el("b", null, (total / 1000).toFixed(2) + " ث"));
        if (firstAt) {
          meta.appendChild(el("span", null, "· أول رد في "));
          meta.appendChild(el("b", null, ((firstAt - started) / 1000).toFixed(2) + " ث"));
        }
        target.wrap.appendChild(meta);
        thread.scrollTop = thread.scrollHeight;
      });
    }).catch(function () {
      if (!failed) { target.wrap.parentNode.removeChild(target.wrap); addError("مش قادرين نوصل للسيرفر. اتأكد من الاتصال وجرّب تاني."); history.pop(); }
    }).then(function () {
      busy = false; sendBtn.disabled = !selected;
      input.focus();
    });
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); send(); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  });
  resetBtn.addEventListener("click", function () { if (!busy) clearThread(); });
  searchEl.addEventListener("input", renderList);
  eye.addEventListener("click", function () {
    var hidden = keyEl.type === "password";
    keyEl.type = hidden ? "text" : "password";
    eye.textContent = hidden ? "إخفاء" : "إظهار";
  });
  keyEl.addEventListener("change", loadModels);
  // التحقق بيحصل وانت بتكتب/بتلصق، مش بس لما تخرج من الخانة.
  var keyTimer = null;
  keyEl.addEventListener("input", function () {
    if (keyTimer) clearTimeout(keyTimer);
    var v = getKey();
    if (!v) { models = []; selected = null; renderList(); setModel(null); setState("الصق مفتاحك عشان نحمّل النماذج.", "warn"); return; }
    if (v === lastLoadedKey) return;
    keyTimer = setTimeout(loadModels, 500);
  });
  keyEl.addEventListener("paste", function () { setTimeout(loadModels, 60); });
  copyBtn.addEventListener("click", function () {
    var txt = codeEl.textContent || "";
    function done() { copyBtn.textContent = "اتنسخ"; setTimeout(function () { copyBtn.textContent = "نسخ الكود"; }, 1400); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, done);
  });
  for (var t = 0; t < tabBtns.length; t++) {
    tabBtns[t].addEventListener("click", function () {
      lang = this.getAttribute("data-lang");
      for (var k = 0; k < tabBtns.length; k++) tabBtns[k].className = tabBtns[k] === this ? "on" : "";
      snippet();
    });
  }

  try { keyEl.value = sessionStorage.getItem(KEYSTORE) || ""; } catch (e) {}
  renderList(); setModel(null); snippet();
  if (keyEl.value) loadModels();
})();
`;

export function playgroundPage({ user, models = [], rate = 60, hasKey = false, todaySpend = 0, balanceEgp = "" }) {
  const labels = {};
  for (const m of models) labels[m.name] = { label: m.label || m.name, free: Boolean(m.freeNow) };
  const data = JSON.stringify(labels).replace(/</g, "\\u003c");
  const balance = balanceEgp || fmtEgpR(user.balance_micros, rate);

  const body = `${STYLE}
  <div class="sec-title"><h1 style="margin:0">التجربة</h1><span class="muted small">جرّب مفتاحك من المتصفح — الأسعار بالجنيه المصري</span></div>

  <div class="card pg-keycard">
    <div class="pg-keyrow">
      <div style="flex:1 1 260px;min-width:0">
        <label for="pg-key">مفتاح API</label>
        <div class="pg-keyfield">
          <input id="pg-key" type="password" dir="ltr" placeholder="sk-suly-…" autocomplete="off" spellcheck="false" />
          <button class="btn btn-sm" type="button" id="pg-eye">إظهار</button>
        </div>
      </div>
      <div class="pg-keystate" id="pg-keystate">الصق مفتاحك عشان نحمّل النماذج.</div>
    </div>
    <p class="small muted" style="margin:10px 0 0">المفتاح بيتحفظ في المتصفح على جهازك بس، وبيتبعت لبوابة سولي لوحدها. معندكش مفتاح؟ <a href="/keys">اعمله من صفحة المفاتيح</a>.</p>
  </div>

  <div class="pg-grid">
    <section class="card pg-chat">
      <div class="pg-head">
        <div>
          <h2 id="pg-modelname">اختار موديل</h2>
          <p class="small muted" id="pg-modelmeta">اختار موديل من القايمة واكتب رسالتك.</p>
        </div>
        <button class="btn btn-sm" id="pg-reset" type="button">مسح</button>
      </div>
      <div class="pg-thread" id="pg-thread"><div class="pg-empty">اختار موديل من القايمة واكتب أول رسالة.</div></div>
      <form class="pg-composer" id="pg-form" autocomplete="off">
        <textarea id="pg-input" rows="2" placeholder="اكتب رسالتك… Enter للإرسال، Shift+Enter لسطر جديد"></textarea>
        <button class="btn btn-primary" id="pg-send" type="submit" disabled>إرسال</button>
      </form>
      <div class="pg-note" id="pg-note">الرد بيظهر وهو بيتكتب (ستريمنج)، وكل رد بيتحسب بتوكنزه وتكلفته. المحادثة في الصفحة بس ومش بتتحفظ.</div>
    </section>

    <aside class="pg-side">
      <div class="card">
        <h2>الموديلات</h2>
        <input id="pg-search" placeholder="دوّر بالاسم…" autocomplete="off" />
        <div class="pg-list" id="pg-list"><div class="pg-empty">محتاج مفتاح شغال الأول.</div></div>
      </div>
      <div class="card">
        <h2>الرصيد</h2>
        <div style="font-size:22px;font-weight:800;font-variant-numeric:tabular-nums">${escapeHtml(balance)}</div>
        <div class="small muted" style="margin-top:6px">${user.daily_cap_micros > 0 ? `استهلاك النهارده ${escapeHtml(fmtEgpR(todaySpend, rate))} من حد ${escapeHtml(fmtEgpR(user.daily_cap_micros, rate))}.` : `استهلاك النهارده ${escapeHtml(fmtEgpR(todaySpend, rate))}.`}</div>
      </div>
    </aside>
  </div>

  <div class="card pg-snipcard">
    <div class="sec-title" style="margin-bottom:0">
      <h2 style="margin:0">الكود اللي شغّلته</h2>
      <div class="pg-tabs">
        <button type="button" class="on" data-lang="curl">cURL</button>
        <button type="button" data-lang="js">JavaScript</button>
      </div>
    </div>
    <pre class="pg-code" id="pg-code">لسه مفيش طلب — أول ما تبعت رسالة، الكود اللي بيشتغل هيظهر هنا.</pre>
    <button class="btn btn-sm" type="button" id="pg-copy">نسخ الكود</button>
  </div>

  <script type="application/json" id="pg-models-data">${data}</script>
  <script>${MD_JS}</script>
  <script>${CLIENT}</script>`;

  return shell({ title: "التجربة", user, active: "playground", body });
}
