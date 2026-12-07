// عرض ردود الموديلات: ماركداون آمن — كل النص بيتعمله escape الأول، وبعد كده بنبني العناصر بأنفسنا.
// مفيش HTML خام من الموديل بيدخل الصفحة أبدًا.
// الكود ده بيتحقن في المتصفح كنص (MD_JS) عشان يشتغل بنفس الشكل في كل صفحة بتعرض رد موديل.

export const MD_JS = `
var mdToHtml = (function () {
function mdToHtml(src) {
  var s = String(src == null ? "" : src).replace(/\\r\\n?/g, "\\n");
  if (!s.trim()) return "";

  function esc(t) {
    return String(t)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function inline(t) {
    var out = esc(t);
    var codes = [];
    out = out.replace(/\`([^\`]+)\`/g, function (m, c) {
      codes.push(c);
      return "\\u0001" + (codes.length - 1) + "\\u0001";
    });
    out = out.replace(/\\*\\*\\*([^*]+)\\*\\*\\*/g, "<strong><em>$1</em></strong>");
    out = out.replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    out = out.replace(/(^|[\\s(،؛])\\*([^*\\n]+)\\*/g, "$1<em>$2</em>");
    out = out.replace(/(^|[\\s(،؛])_([^_\\n]+)_/g, "$1<em>$2</em>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/\\[([^\\]]+)\\]\\(([^)\\s]+)\\)/g, function (m, label, url) {
      if (!/^(https?:\\/\\/|mailto:)/i.test(url)) return m;
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer nofollow">' + label + "</a>";
    });
    out = out.replace(/\\u0001(\\d+)\\u0001/g, function (m, i) {
      return '<code dir="ltr">' + codes[Number(i)] + "</code>";
    });
    return out;
  }

  function indentOf(l) {
    var m = String(l).match(/^[ \\t]*/);
    return m ? m[0].replace(/\\t/g, "  ").length : 0;
  }
  function isBlank(l) {
    return !String(l).trim();
  }
  function isFence(l) {
    return /^\`\`\`/.test(String(l).trim());
  }
  function isHeading(l) {
    return /^#{1,6}\\s+/.test(String(l).trim());
  }
  function isQuote(l) {
    return /^>\\s?/.test(String(l).trim());
  }
  function isItem(l) {
    return /^([-*+]|\\d+[.)])\\s+/.test(String(l).trim());
  }

  function cells(row) {
    return String(row)
      .trim()
      .replace(/^\\|/, "")
      .replace(/\\|$/, "")
      .split("|")
      .map(function (c) {
        return c.trim();
      });
  }

  function renderBlocks(ls) {
    var out = [];
    var k = 0;
    while (k < ls.length) {
      var line = ls[k];
      if (isBlank(line)) {
        k++;
        continue;
      }
      var t = String(line).trim();

      if (isFence(t)) {
        var lang = t.slice(3).trim().replace(/[^\\w+#.-]/g, "");
        var buf = [];
        k++;
        while (k < ls.length && !isFence(ls[k])) {
          buf.push(ls[k]);
          k++;
        }
        k++;
        out.push(
          '<pre class="md-pre" dir="ltr"><code' +
            (lang ? ' class="lang-' + esc(lang) + '"' : "") +
            ">" +
            esc(buf.join("\\n")) +
            "</code></pre>"
        );
        continue;
      }

      var h = t.match(/^(#{1,6})\\s+(.*?)\\s*#*$/);
      if (h) {
        var lv = h[1].length;
        out.push("<h" + lv + ">" + inline(h[2]) + "</h" + lv + ">");
        k++;
        continue;
      }

      if (/^([-*_])\\s*(\\1\\s*){2,}$/.test(t)) {
        out.push("<hr>");
        k++;
        continue;
      }

      if (isQuote(t)) {
        var qbuf = [];
        while (k < ls.length && isQuote(ls[k])) {
          qbuf.push(String(ls[k]).replace(/^\\s*>\\s?/, ""));
          k++;
        }
        out.push("<blockquote>" + renderBlocks(qbuf) + "</blockquote>");
        continue;
      }

      if (t.indexOf("|") !== -1 && k + 1 < ls.length && /^[|\\s:\\-]+$/.test(String(ls[k + 1]).trim()) && /-/.test(String(ls[k + 1]))) {
        var head = cells(t);
        k += 2;
        var rows = [];
        while (k < ls.length && !isBlank(ls[k]) && String(ls[k]).indexOf("|") !== -1) {
          rows.push(cells(ls[k]));
          k++;
        }
        var tbl = "<table><thead><tr>";
        for (var hi = 0; hi < head.length; hi++) tbl += "<th>" + inline(head[hi]) + "</th>";
        tbl += "</tr></thead><tbody>";
        for (var ri = 0; ri < rows.length; ri++) {
          tbl += "<tr>";
          for (var ci = 0; ci < head.length; ci++) tbl += "<td>" + inline(rows[ri][ci] || "") + "</td>";
          tbl += "</tr>";
        }
        out.push(tbl + "</tbody></table>");
        continue;
      }

      if (isItem(t)) {
        var baseIndent = indentOf(line);
        var ordered = /^\\d/.test(t);
        var items = [];
        while (k < ls.length) {
          var l2 = ls[k];
          if (isBlank(l2)) {
            var nk = k + 1;
            while (nk < ls.length && isBlank(ls[nk])) nk++;
            if (nk < ls.length && indentOf(ls[nk]) > baseIndent && isItem(ls[nk])) {
              k = nk;
              continue;
            }
            break;
          }
          var mm = String(l2).match(/^(\\s*)([-*+]|\\d+[.)])\\s+(.*)$/);
          var ind = indentOf(l2);
          if (mm && ind <= baseIndent) {
            if (/^\\d/.test(mm[2]) !== ordered) break;
            items.push({ text: mm[3], sub: [] });
            k++;
            continue;
          }
          if (items.length && ind > baseIndent) {
            var strip = Math.min(ind, baseIndent + 2);
            items[items.length - 1].sub.push(String(l2).slice(strip));
            k++;
            continue;
          }
          break;
        }
        var tag = ordered ? "ol" : "ul";
        var lis = "";
        for (var ii = 0; ii < items.length; ii++) {
          var body = inline(items[ii].text);
          if (items[ii].sub.length) body += renderBlocks(items[ii].sub);
          lis += "<li>" + body + "</li>";
        }
        out.push("<" + tag + ">" + lis + "</" + tag + ">");
        continue;
      }

      var pbuf = [];
      while (
        k < ls.length &&
        !isBlank(ls[k]) &&
        !isFence(ls[k]) &&
        !isHeading(ls[k]) &&
        !isQuote(ls[k]) &&
        !isItem(ls[k])
      ) {
        pbuf.push(String(ls[k]).trim());
        k++;
      }
      var parts = [];
      for (var pi = 0; pi < pbuf.length; pi++) parts.push(inline(pbuf[pi]));
      out.push("<p>" + parts.join("<br>") + "</p>");
    }
    return out.join("");
  }

  return renderBlocks(s.split("\\n"));
}

return mdToHtml;
})();
`;

// ستايل الماركداون — بيتحط جوّه <style> في الصفحة اللي بتعرض الردود.
export const MD_CSS = `
.md{white-space:normal;overflow-wrap:anywhere;line-height:1.8}
.md p{margin:0 0 8px}
.md>*:first-child{margin-top:0}
.md>*:last-child{margin-bottom:0}
.md h1,.md h2,.md h3,.md h4,.md h5,.md h6{margin:12px 0 6px;line-height:1.4;font-weight:800}
.md h1{font-size:19px}
.md h2{font-size:17.5px}
.md h3{font-size:16px}
.md h4,.md h5,.md h6{font-size:15px}
.md ul,.md ol{margin:6px 0 8px;padding-inline-start:22px}
.md li{margin:3px 0}
.md li>ul,.md li>ol{margin:3px 0}
.md strong{font-weight:800}
.md code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;direction:ltr;unicode-bidi:embed;background:rgba(120,140,190,.18);padding:1px 5px;border-radius:5px;font-size:13px}
.md .md-pre{direction:ltr;text-align:left;background:rgba(8,12,24,.62);border:1px solid var(--line,rgba(255,255,255,.12));border-radius:10px;padding:10px 12px;overflow:auto;margin:8px 0}
.md .md-pre code{background:none;padding:0;font-size:12.5px;line-height:1.7;white-space:pre}
.md table{border-collapse:collapse;margin:8px 0;font-size:13.5px;display:block;max-width:100%;overflow:auto}
.md th,.md td{border:1px solid var(--line,rgba(255,255,255,.14));padding:6px 10px;text-align:start}
.md th{background:rgba(120,140,190,.12);font-weight:700}
.md blockquote{margin:8px 0;padding:2px 12px;border-inline-start:3px solid rgba(120,140,190,.55);color:inherit;opacity:.92}
.md a{color:var(--accent,#4D6BFE);text-decoration:underline}
.md hr{border:0;border-top:1px solid var(--line,rgba(255,255,255,.14));margin:10px 0}
`;
