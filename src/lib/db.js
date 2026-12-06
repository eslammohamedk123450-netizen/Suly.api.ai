// طبقة رقيقة فوق D1

export async function one(env, sql, params = []) {
  return await env.DB.prepare(sql).bind(...params).first();
}

export async function all(env, sql, params = []) {
  const res = await env.DB.prepare(sql).bind(...params).all();
  return res.results || [];
}

export async function run(env, sql, params = []) {
  return await env.DB.prepare(sql).bind(...params).run();
}

export async function batch(env, statements) {
  return await env.DB.batch(statements);
}

export function newId(prefix = "") {
  return prefix + crypto.randomUUID().replace(/-/g, "");
}

export function nowIso() {
  return new Date().toISOString();
}
