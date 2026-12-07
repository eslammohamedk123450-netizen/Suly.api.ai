// نسخة احتياطية يومية من كل الجداول، جوه D1 نفسه، وآخر ٣٠ نسخة بس بتتحفظ.
// ملاحظة مهمة: النسخة دي بتحمي من غلطة كتابة أو حذف صفوف، مش من ضياع قاعدة البيانات نفسها.
import { all, one, run, newId, nowIso } from "./db.js";
import { APP_NAME } from "../config.js";

export const BACKUP_TABLES = [
  "users",
  "api_keys",
  "invite_codes",
  "requests",
  "settings",
  "admin_log",
  "families",
  "models",
  "providers",
  "provider_keys",
  "topups",
  "topup_requests",
  "email_codes",
  "model_targets",
  "model_costs",
  "provider_models",
  "notifications",
  "topup_proofs",
];

export const BACKUP_KEEP = 30;
const CHUNK_CHARS = 200000; // أقصى طول للصف الواحد في D1 أقل من كده بكتير

export async function createBackup(env, { reason = "cron" } = {}) {
  const createdAt = nowIso();
  const snapshot = { app: APP_NAME, created_at: createdAt, reason, tables: {} };
  for (const t of BACKUP_TABLES) {
    try {
      snapshot.tables[t] = await all(env, `SELECT * FROM ${t}`);
    } catch (err) {
      snapshot.tables[t] = { error: String(err && err.message ? err.message : err) };
    }
  }
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json).length;
  const id = newId("bkp_");
  const parts = Math.max(1, Math.ceil(json.length / CHUNK_CHARS));
  await run(env, "INSERT INTO backups (id, created_at, tables, bytes, parts, reason) VALUES (?, ?, ?, ?, ?, ?)", [
    id,
    createdAt,
    JSON.stringify(BACKUP_TABLES),
    bytes,
    parts,
    reason,
  ]);
  for (let i = 0; i < parts; i += 1) {
    await run(env, "INSERT INTO backup_chunks (backup_id, seq, data) VALUES (?, ?, ?)", [id, i, json.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS)]);
  }
  const pruned = await pruneBackups(env);
  return { id, bytes, parts, createdAt, pruned };
}

export async function pruneBackups(env) {
  const keep = await all(env, "SELECT id FROM backups ORDER BY created_at DESC LIMIT ?", [BACKUP_KEEP]);
  const keepIds = new Set(keep.map((r) => r.id));
  const rows = await all(env, "SELECT id FROM backups");
  const drop = rows.map((r) => r.id).filter((id) => !keepIds.has(id));
  for (const id of drop) {
    await run(env, "DELETE FROM backup_chunks WHERE backup_id = ?", [id]);
    await run(env, "DELETE FROM backups WHERE id = ?", [id]);
  }
  return drop.length;
}

export async function listBackups(env, limit = 30) {
  return await all(env, "SELECT id, created_at, tables, bytes, parts, reason FROM backups ORDER BY created_at DESC LIMIT ?", [limit]);
}

export async function backupJson(env, id) {
  const meta = await one(env, "SELECT * FROM backups WHERE id = ?", [id]);
  if (!meta) return null;
  const chunks = await all(env, "SELECT seq, data FROM backup_chunks WHERE backup_id = ? ORDER BY seq ASC", [id]);
  return { meta, json: chunks.map((c) => c.data).join("") };
}

export async function latestBackup(env) {
  return await one(env, "SELECT id, created_at, bytes, parts FROM backups ORDER BY created_at DESC LIMIT 1");
}
