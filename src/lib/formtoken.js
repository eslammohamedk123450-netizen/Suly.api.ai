// توكن استخدام-مرة-واحدة لأي فورم بيغيّر فلوس.
// التنفيذ الأول بيكتب الصف في settings، وأي محاولة تانية بنفس التوكن بتتصادم وترجع false.
// (مش محتاج جدول جديد، والكتابة ذرّية بـINSERT OR IGNORE.)
import { nowIso } from "./db.js";

export async function issueMoneyToken(env, userId, purpose) {
  return "mt_" + crypto.randomUUID().replace(/-/g, "");
}

export async function consumeMoneyToken(env, token, purpose) {
  const t = String(token || "");
  if (!t.startsWith("mt_") || t.length < 20) return false;
  try {
    const res = await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)")
      .bind("once:" + t, purpose + ":" + nowIso())
      .run();
    if (Math.random() < 0.05) {
      try {
        await env.DB.prepare("DELETE FROM settings WHERE key LIKE 'once:%' AND value < ?")
          .bind(new Date(Date.now() - 24 * 3600 * 1000).toISOString())
          .run();
      } catch {}
    }
    return Number(res?.meta?.changes ?? 0) > 0;
  } catch (err) {
    console.log("money-token-consume-failed", String((err && err.message) || err).slice(0, 120));
    return false;
  }
}
