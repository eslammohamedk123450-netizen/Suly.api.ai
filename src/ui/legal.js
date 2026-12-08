// الصفحات القانونية: النص النهائي المعتمد بيتقرا من ملفات نصية زي ما هو،
// من غير أي إعادة صياغة أو تعديل — بس تحويله لعناوين وفقرات ونقط.
import { shell } from "./layout.js";
import { escapeHtml } from "../lib/http.js";
import termsText from "../knowledge/legal/terms.md";
import privacyText from "../knowledge/legal/privacy.md";
import refundsText from "../knowledge/legal/refunds.md";
import acceptableText from "../knowledge/legal/acceptable-use.md";
import securityText from "../knowledge/legal/security.md";

export const LEGAL_PAGES = [
  {
    path: "/terms",
    key: "terms",
    text: termsText,
    title: "شروط الاستخدام",
    description: "شروط استخدام منصة Suly AI: الحساب، مفاتيح الـAPI، الاستخدام، والمسؤوليات.",
  },
  {
    path: "/privacy",
    key: "privacy",
    text: privacyText,
    title: "سياسة الخصوصية",
    description: "سياسة الخصوصية في Suly AI: البيانات اللي بنجمعها، ليه، ومين يقدر يشوفها.",
  },
  {
    path: "/refunds",
    key: "refunds",
    text: refundsText,
    title: "سياسة الشحن والاسترداد",
    description: "سياسة الشحن والاسترداد في Suly AI: طرق الشحن، مدة الإضافة، وحالات الاسترداد.",
  },
  {
    path: "/acceptable-use",
    key: "acceptable-use",
    text: acceptableText,
    title: "سياسة الاستخدام المقبول",
    description: "سياسة الاستخدام المقبول في Suly AI: إيه المسموح وإيه الممنوع في استخدام المنصة.",
  },
  {
    path: "/security",
    key: "security",
    text: securityText,
    title: "الأمان",
    description: "كيف بنحمي حسابك وبياناتك في Suly AI، وإيه اللي تعمله لو شكيت في أي حاجة.",
  },
];

export function legalPage(key, user = null) {
  const page = LEGAL_PAGES.find((p) => p.key === key);
  if (!page) return null;
  const lines = String(page.text || "").split(/\r?\n/);
  const out = [];
  let list = [];
  let heading = null;
  const flushList = () => {
    if (list.length) {
      out.push(`<ul class="leg-ul">${list.map((li) => `<li>${escapeHtml(li)}</li>`).join("")}</ul>`);
      list = [];
    }
  };
  const flushHeading = () => {
    if (heading) {
      out.push(`<h2 class="leg-h2">${escapeHtml(heading)}</h2>`);
      heading = null;
    }
  };
  let firstTitleSeen = false;
  const isStep = (t) => /^[٠-٩0-9]+[.)]\s+/.test(t) && t.length < 120;
  const rawLines = lines.map((l) => l.trim());
  const nextNumbered = (i) => {
    for (let k = i + 1; k < rawLines.length; k++) {
      if (!rawLines[k]) continue;
      return isStep(rawLines[k]);
    }
    return false;
  };
  let stepRun = [];
  const flushSteps = () => {
    if (stepRun.length) {
      out.push(`<ol class="leg-steps">${stepRun.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ol>`);
      stepRun = [];
    }
  };
  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const line = raw.trim();
    if (!line) continue;
    // سلسلة خطوات مرقّمة متتالية (٢ أو أكتر) = قايمة خطوات، مش عنوان قسم.
    if (firstTitleSeen && isStep(line) && nextNumbered(idx)) {
      flushList();
      flushHeading();
      stepRun.push(line.replace(/^[٠-٩0-9]+[.)]\s+/, ""));
      continue;
    }
    flushSteps();
    if (!firstTitleSeen) {
      firstTitleSeen = true; // أول سطر هو عنوان الصفحة، وبيتعرض في الهيدر
      continue;
    }
    if (/^[-•]\s+/.test(line)) {
      flushHeading();
      list.push(line.replace(/^[-•]\s+/, ""));
      continue;
    }
    flushList();
    if (/^[٠-٩0-9]+[.)]/.test(line) && line.length < 120) {
      flushHeading();
      heading = line;
      continue;
    }
    flushHeading();
    if (/^آخر تحديث/.test(line)) {
      out.push(`<p class="leg-upd">${escapeHtml(line)}</p>`);
      continue;
    }
    out.push(`<p class="leg-p">${escapeHtml(line)}</p>`);
  }
  flushSteps();
  flushList();
  flushHeading();

  const body = `
  <style>
  .leg{max-width:820px;margin:0 auto;padding:28px 0 10px}
  .leg h1{font-size:28px;margin:0 0 6px}
  .leg .leg-upd{color:var(--muted);font-size:13px;margin:0 0 22px}
  .leg-h2{font-size:18px;margin:26px 0 10px}
  .leg-p{line-height:1.95;margin:0 0 12px;color:var(--text)}
  .leg-steps{margin:0 0 16px;padding-inline-start:24px;line-height:1.9;color:var(--text)}
  .leg-steps li{margin-bottom:7px;font-size:15.5px}
  .leg-ul{margin:0 0 14px;padding-inline-start:22px;line-height:1.95;color:var(--text)}
  .leg-ul li{margin-bottom:4px}
  </style>
  <div class="leg">
    <h1>${escapeHtml(page.title)}</h1>
    ${out.join("\n    ")}
  </div>`;
  return shell({ title: page.title, user, body, showNav: !!user, description: page.description, path: page.path });
}
