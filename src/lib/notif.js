// أنواع الإشعارات والوجهة اللي كل نوع بيفتحها — مكان واحد يشاركه الجرس والصفحة ولوحة الأدمن.

export const NOTIF_KINDS = {
  topup: { label: "شحن رصيد", cls: "ok" },
  reject: { label: "رفض", cls: "bad" },
  approval: { label: "موافقة", cls: "" },
  free: { label: "إشعار", cls: "" },
};

// الوجهة الافتراضية للنوع لما الإشعار نفسه ميكونش معاه لينك مخزّن.
// اللي مالوش وجهة معنى (موافقة/إشعار عام) بيسيب اللوحة تفتح وتعلّم مقروء من غير تنقّل.
export const NOTIF_TARGETS = {
  topup: "/billing",
  reject: "/billing",
  approval: "",
  free: "",
};

// مسار داخلي بس: ممنوع // أو أي سكيم، عشان مفيش تحويل لموقع تاني.
export function safePath(link) {
  const l = String(link || "").trim();
  if (!l) return "";
  if (!l.startsWith("/") || l.startsWith("//")) return "";
  return l.slice(0, 200);
}

export function notifTarget(kind, link) {
  const direct = safePath(link);
  if (direct) return direct;
  return NOTIF_TARGETS[String(kind || "").trim()] || "";
}
