// المزوّدون ومفاتيحهم — إضافة مزوّدين ومفاتيح متعددة لكل مزوّد، وتشفير المفاتيح.
import { all, one, run, newId, nowIso } from "./db.js";
import { encryptSecret, decryptSecret, keyHint } from "./secrets.js";

export async function listProviders(env) {
  try {
    return await all(env, "SELECT * FROM providers ORDER BY created_at ASC");
  } catch {
    return [];
  }
}

export async function providerById(env, id) {
  if (!id) return null;
  return await one(env, "SELECT * FROM providers WHERE id = ?", [id]);
}

export async function listProviderKeys(env, providerId) {
  return await all(env, "SELECT * FROM provider_keys WHERE provider_id = ? ORDER BY created_at ASC", [providerId]);
}

export async function addProvider(env, { name, base_url, kind = "openai" }) {
  const n = String(name || "").trim().slice(0, 60);
  const url = String(base_url || "").trim().replace(/\/+$/, "");
  if (!n || !/^https?:\/\//.test(url)) return { ok: false, error: "لازم اسم ورابط يبدأ بـ https://" };
  const id = newId("prv_");
  await run(env, "INSERT INTO providers (id, name, base_url, kind, created_at) VALUES (?, ?, ?, ?, ?)", [id, n, url, kind, nowIso()]);
  return { ok: true, id };
}

export async function addProviderKey(env, { providerId, label, plain }) {
  const secret = String(plain || "").trim();
  if (!secret) return { ok: false, error: "المفتاح فاضي." };
  const provider = await providerById(env, providerId);
  if (!provider) return { ok: false, error: "المزوّد غير موجود." };
  const enc = await encryptSecret(env, secret);
  const id = newId("pkey_");
  await run(env, "INSERT INTO provider_keys (id, provider_id, label, key_enc, key_hint, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)", [
    id, providerId, String(label || "مفتاح").slice(0, 40), enc, keyHint(secret), nowIso(),
  ]);
  return { ok: true, id, hint: keyHint(secret) };
}

export async function setProviderKeyStatus(env, providerId, keyId, status) {
  await run(env, "UPDATE provider_keys SET status = ? WHERE id = ? AND provider_id = ?", [status, keyId, providerId]);
}

export async function deleteProviderKey(env, providerId, keyId) {
  await run(env, "DELETE FROM provider_keys WHERE id = ? AND provider_id = ?", [keyId, providerId]);
}

/** المفتاح الفعّال للمزوّد، مفكوك للتشفير وقت الاستخدام بس. */
export async function activeProviderKey(env, providerId) {
  const row = await one(env, "SELECT * FROM provider_keys WHERE provider_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1", [providerId]);
  if (!row) return null;
  try {
    return await decryptSecret(env, row.key_enc);
  } catch {
    return null;
  }
}

/** مفتاح مزوّد بعينه (مش الأحدث) — بيستخدمه توجيه نماذج الموديل. */
export async function keyById(env, keyId) {
  const row = await one(env, "SELECT * FROM provider_keys WHERE id = ?", [keyId]);
  if (!row) return null;
  try {
    return await decryptSecret(env, row.key_enc);
  } catch {
    return null;
  }
}
