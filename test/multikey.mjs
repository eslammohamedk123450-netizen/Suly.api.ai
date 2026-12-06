const BASE = process.env.BASE || "https://suly-api.eslammohamedk123450.workers.dev";
const out = [];
const log = (...a) => { console.log(...a); out.push(a.join(" ")); };

const cookie = (await import("node:fs")).readFileSync("/tmp/.demo_cookie", "utf8").trim();
log("using session cookie for demo user");

const dash = async () => (await fetch(BASE + "/dashboard", { headers: { cookie } })).text();

let html = await dash();
log("dashboard has keys section:", html.includes("مفاتيح الـ API"));
log("brand shows 'Suly AI':", html.includes("Suly AI"), "| old name present:", html.includes("Suly.Api.Ai"));

const mk = async (label) => {
  const r = await fetch(BASE + "/dashboard/keys", {
    method: "POST", headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ label }),
  });
  const t = await r.text();
  const k = (t.match(/sk-suly-[A-Za-z0-9]+/) || [])[0];
  log(`create "${label}":`, r.status, k ? k.slice(0, 16) + "…" : "NO KEY IN PAGE");
  return { key: k, html: t };
};
const a = await mk("production");
const b = await mk("test");

// parse key ids from dashboard rows
html = await dash();
const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
const keys = rows.map((r) => ({
  label: (r.match(/<strong>([^<]*)<\/strong>/) || [])[1],
  id: (r.match(/name="id" value="([^"]+)"/) || [])[1],
  revoked: r.includes("متوقف"),
})).filter((k) => k.label);
log("keys on dashboard:", JSON.stringify(keys));

const chat = async (key, tag) => {
  const r = await fetch(BASE + "/v1/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({ model: "suly-onyx", messages: [{ role: "user", content: "قل كلمة واحدة: تمام" }], max_tokens: 5 }),
  });
  const t = await r.text();
  log(`${tag}:`, r.status, t.slice(0, 110).replace(/\n/g, " "));
  return r.status;
};
const s1 = await chat(a.key, "key A before revoke");
const s2 = await chat(b.key, "key B before revoke");

// revoke A
const idA = keys.find((k) => k.label === "production")?.id;
const rr = await fetch(BASE + "/dashboard/keys/revoke", {
  method: "POST", redirect: "manual",
  headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ id: idA }),
});
log("revoke A:", rr.status, rr.headers.get("location") || "");

const s1b = await chat(a.key, "key A after revoke");
const s2b = await chat(b.key, "key B after revoke");
html = await dash();
log("dashboard after revoke:", JSON.stringify([...html.matchAll(/<strong>([^<]*)<\/strong>/g)].map((m) => m[1])),
    "| revoked shown:", (html.match(/متوقف/g) || []).length);
log("RESULT:", s1 === 200 && s2 === 200 && s1b === 401 && s2b === 200 ? "PASS" : "CHECK");
