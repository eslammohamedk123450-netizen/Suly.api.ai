// أكواد الدعوة: كود شخصي لكل مستخدم + مفتاح فتح التسجيل للكل
import { all, one, run, nowIso } from "./db.js";
import { randomCode } from "./auth.js";

// التسجيل مفتوح افتراضيًا. القيمة دي بتتغير بس من لوحة التحكم (مفتاح «تفعيل الدعوات»).
export async function signupOpen(env) {
  const row = await one(env, "SELECT value FROM settings WHERE key = 'signup_open'");
  // الافتراضي مفتوح: لو الإعداد مش موجود، أي حد يقدر يعمل حساب من غير كود.
  if (!row) return true;
  return String(row.value) !== "0";
}

export async function setSignupOpen(env, open) {
  await run(
    env,
    "INSERT INTO settings (key, value) VALUES ('signup_open', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [open ? "1" : "0"]
  );
}

/** كود الدعوة الشخصي بتاع المستخدم — بيتعمل أول مرة وبيفضل ثابت. */
export async function ensureUserInvite(env, user) {
  const existing = await one(env, "SELECT * FROM invite_codes WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1", [user.id]);
  if (existing) return existing;
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = randomCode(8);
    const clash = await one(env, "SELECT code FROM invite_codes WHERE code = ?", [code]);
    if (clash) continue;
    await run(
      env,
      `INSERT INTO invite_codes (code, note, max_uses, used_count, revoked, created_by, owner_id, created_at)
       VALUES (?, ?, 0, 0, 0, ?, ?, ?)`,
      [code, `دعوة ${user.email}`, user.id, user.id, nowIso()]
    );
    return await one(env, "SELECT * FROM invite_codes WHERE code = ?", [code]);
  }
  return null;
}

/** التحقق من كود الدعوة واستهلاكه. max_uses = 0 يعني بلا حد. */
export async function consumeInvite(env, rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) return { ok: false, error: "محتاج كود دعوة عشان تعمل حساب." };
  const row = await one(env, "SELECT * FROM invite_codes WHERE code = ?", [code]);
  if (!row) return { ok: false, error: "كود الدعوة غير موجود." };
  if (row.revoked) return { ok: false, error: "كود الدعوة ملغي." };
  if (row.max_uses > 0 && row.used_count >= row.max_uses) return { ok: false, error: "كود الدعوة استُخدم بالفعل." };
  await run(env, "UPDATE invite_codes SET used_count = used_count + 1 WHERE code = ?", [code]);
  return { ok: true, code };
}

/** يربط الكود الشخصي بالمستخدم بعد ما الحساب يتعمل. */
export async function noteUserInviteUsed(env, user, code) {
  if (code) await run(env, "UPDATE users SET invite_code = ? WHERE id = ?", [code, user.id]);
  return await ensureUserInvite(env, user);
}

export async function listUserInvites(env, userId) {
  return await all(env, "SELECT * FROM invite_codes WHERE owner_id = ? ORDER BY created_at ASC", [userId]);
}
