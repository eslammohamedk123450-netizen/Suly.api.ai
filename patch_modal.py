import io, re, sys

P = 'src/ui/pages.js'
s = open(P, encoding='utf-8').read()

# 1) copy icon constant
anchor = "const ICON_COIN = "
i = s.index(anchor)
line_end = s.index("\n", i) + 1
icon = "const ICON_COPY = '<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><rect x=\"9\" y=\"9\" width=\"11\" height=\"11\" rx=\"2\"/><path d=\"M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1\"/></svg>';\n"
s = s[:line_end] + icon + s[line_end:]

# 2) quick amount presets
old = "const wanted = [100, 200, 500, 1000, 2000].filter((v) => v >= TOPUP_MIN_EGP && v <= TOPUP_MAX_EGP);"
new = "const wanted = [50, 100, 200, 500, 1000].filter((v) => v >= TOPUP_MIN_EGP && v <= TOPUP_MAX_EGP);"
assert old in s
s = s.replace(old, new, 1)

# 3) min/max text helpers right after amountBtns
old = '  const amountBtns = presets.map((egp) => `<button class="amt" type="button" data-amt="${egp}"><b>${egp}</b><small>ج.م</small></button>`).join("");'
assert old in s
new = old + """
  const minTxt = Number(TOPUP_MIN_EGP).toFixed(2);
  const maxTxt = String(Number(TOPUP_MAX_EGP).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",")) + ".00";"""
s = s.replace(old, new, 1)

# 4) replace the modal block
start_marker = '  <div class="tmodal" id="tmodal" aria-hidden="true">'
end_marker = '  <script>\n  (function () {\n    var modal'
a = s.index(start_marker)
b = s.index(end_marker, a)
modal = '''  <div class="tmodal" id="tmodal" aria-hidden="true">
    <div class="tbox" role="dialog" aria-modal="true" aria-label="شحن رصيد">
      <div class="thead"><h2>اشحن رصيدك</h2><button type="button" id="tclose" aria-label="إغلاق">✕</button></div>
      <p class="tsub">اختار المبلغ ووسيلة الدفع، حوّل المبلغ، وبعدين اكتب الرقم اللي حوّلت منه.</p>
      <form method="post" action="/billing/topup/submit" id="tform">
        <div class="tstep">المبلغ (ج.م)</div>
        <input id="amtInput" name="amount" inputmode="decimal" autocomplete="off" placeholder="مثال: 100" dir="ltr" aria-label="المبلغ بالجنيه" required>
        <div class="amt-row">${amountBtns}</div>
        <p class="small muted" style="margin:8px 0 0">أقل مبلغ للشحن: ${minTxt} ج.م — أقصى مبلغ: ${maxTxt} ج.م</p>

        <div class="tstep">وسيلة الدفع</div>
        <label class="paypick">
          <input type="radio" name="method" value="wallet" checked>
          <span class="pico">${ICON_WALLET}</span>
          <span><b>محفظة إلكترونية</b><small>حوّل وابعت رقم اللي حوّلت منه</small></span>
        </label>

        ${
          walletReady
            ? `<div class="paynum">
          <span class="plab">حوّل المبلغ إلى هذا الرقم/الحساب</span>
          <span class="pval mono" dir="ltr">${escapeHtml(walletDigits)}</span>
          <button type="button" class="copybtn" id="copyWallet" data-copy="${escapeHtml(walletDigits)}" aria-label="انسخ رقم المحفظة">${ICON_COPY}<span id="copyLabel">نسخ</span></button>
        </div>
        <p class="small muted" style="margin:8px 0 0">حوّل وابعت رقم اللي حوّلت منه.</p>`
            : `<p class="small muted" style="margin:8px 0 0">بيانات المحفظة هتظهر بعد تأكيد بريدك.</p>`
        }

        <div class="tstep">الرقم الذي حوّلت منه</div>
        <input id="senderInput" name="sender" inputmode="numeric" maxlength="11" autocomplete="off" placeholder="01xxxxxxxxx" dir="ltr" required>
        <p class="small muted" style="margin:6px 0 0">نستخدمه لمطابقة تحويلك والموافقة عليه بسرعة.</p>

        <div class="tstep">ملاحظة (اختياري)</div>
        <textarea id="noteInput" name="note" rows="2" maxlength="300" placeholder="أي تفاصيل إضافية"></textarea>

        <div class="tstep">صورة التحويل</div>
        <label class="filebox" id="filebox">
          <input type="file" id="tproof" accept="image/*" required>
          <span id="filelabel">ارفع صورة التحويل — إجباري</span>
        </label>
        <input type="hidden" name="proof" id="tproofdata">
        <img id="tprev" class="tprev" alt="صورة التحويل" hidden>

        <button class="btn btn-primary btn-send" type="submit" id="tsubmit">إرسال طلب الشحن</button>
        <p class="small muted" style="margin:10px 0 0">الرصيد بيزيد بعد مراجعة الإيصال.</p>
      </form>
    </div>
  </div>

'''
s = s[:a] + modal + s[b:]

# 5) CSS additions after the amount grid rules
old = "  .amt-grid .amt-custom input{height:54px;text-align:center;font-weight:700}\n"
assert old in s
css = old + """  .tbox .tsub{font-size:13px;color:var(--muted);margin:0 0 4px;line-height:1.6}
  .tbox textarea{width:100%;min-height:62px;padding:10px 12px;border-radius:11px;border:1px solid var(--line2);background:var(--bg2);font:inherit;font-size:14px;color:var(--text);resize:vertical;box-sizing:border-box}
  .tbox .amt-row{margin-top:8px}
  .paynum{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 10px}
  .paynum .plab{grid-column:1 / -1;font-size:12.5px;color:var(--muted)}
  .paynum .pval{grid-column:1;font-size:19px;font-weight:800;letter-spacing:1px;direction:ltr;text-align:left;unicode-bidi:isolate}
  .paynum .copybtn{grid-column:2;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px}
  .paynum .copybtn svg{width:15px;height:15px;flex:0 0 15px}
  @media(max-width:420px){.paynum .pval{font-size:17px}.paynum .copybtn{height:34px;padding:0 10px}}
"""
s = s.replace(old, css, 1)

# 6) copy button label now lives in a span
old = """        var done = function () {
          copyBtn.textContent = 'اتنسخ ✓';
          copyBtn.classList.add('on');
          setTimeout(function () { copyBtn.textContent = 'نسخ'; copyBtn.classList.remove('on'); }, 1600);
        };"""
assert old in s
new = """        var lbl = document.getElementById('copyLabel') || copyBtn;
        var done = function () {
          lbl.textContent = 'اتنسخ ✓';
          copyBtn.classList.add('on');
          setTimeout(function () { lbl.textContent = 'نسخ'; copyBtn.classList.remove('on'); }, 1600);
        };"""
s = s.replace(old, new, 1)

# 7) amount bounds validation on submit
old = """      if (!amt.value) {
        e.preventDefault();
        amt.focus();
        return;
      }"""
assert old in s
new = """      var rawAmt = String(amt.value || '').replace(/,/g, '').trim();
      var num = Number(rawAmt);
      var minV = ${MIN}, maxV = ${MAX};
      if (!rawAmt || !isFinite(num) || num < minV || num > maxV) {
        e.preventDefault();
        amt.style.borderColor = '#E5484D';
        amt.focus();
        return;
      }"""
new = new.replace('${MIN}', 'MIN_EGP').replace('${MAX}', 'MAX_EGP')
s = s.replace(old, new, 1)

# declare MIN_EGP / MAX_EGP in the script
old = "    var amt = document.getElementById('amtInput');"
assert old in s
new = "    var MIN_EGP = ${TOPUP_MIN_EGP}, MAX_EGP = ${TOPUP_MAX_EGP};\n" + old
s = s.replace(old, new, 1)

open(P, 'w', encoding='utf-8').write(s)
print('pages.js ok')
