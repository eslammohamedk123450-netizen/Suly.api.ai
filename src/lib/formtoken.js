// توكن استخدام-مرة-واحدة لأي فورم بيغيّر فلوس: بيتولد مع عرض الصفحة، وبيتستهلك بأول تنفيذ.
// ده بيمنع الضغط المزدوج وإعادة إرسال نفس الطلب بعد الريفريش.
import { newId, nowIso } from "./db.js";

export async function issueMoneyToken(env, userId, purpose) {
  const token = newId("mt_");
  try {
    await env.DB.prepare("INSERT INTO form_tokens (token, user_id, purpose, created_at) VALUES (?, ?, ?, ?)")
      .bind(token, userId, purpose, nowIso())
      .run();
    await env.DB.prepare("DELETE FROM form_tokens WHERE created_at < ?")
      .bind(new Date(Date.now() - 24 * 3600 * 1000).toISOString())
      .run();
  } catch (err) {
    console.log("money-token-issue-failed", String((err && err.message) || err).slice(0, 120));
  }
  return token;
}

/** بيرجع true أول مرة بس. أي محاولة تانية بنفس التوكن بترجع false. */
export async function consumeMoneyToken(env, token, purpose) {
  if (!token) return false;
  try {
    const res = await env.DB.prepare(
      "UPDATE form_tokens SET used_at = ? WHERE token = ? AND purpose = ? AND used_at IS NULL"
    )
      .bind(nowIso(), token, purpose)
      .run();
    return Number(res?.meta?.changes ?? 0) > 0;
  } catch (err) {
    console.log("money-token-consume-failed", String((err && err.message) || err).slice(0, 120));
    return false;
  }
}
