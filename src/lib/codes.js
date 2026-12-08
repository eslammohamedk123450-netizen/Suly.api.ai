// توليد أكواد البوت. المتصفح بيكلّم سيرفر البوابة، والسيرفر هو اللي بيكلّم Apps Script.
// كده مفيش JSONP ولا redirect من جوجل على شبكة الموبايل، والرد بيوصل same-origin.
//
// السقف: ٣ أكواد لكل جهاز في أي ٦ ساعات متحركة. مفتاح الجهاز = معرّف من المتصفح،
// ولو التخزين مقفول بيرجع لبصمة الـIP. الاسم مش مفتاح، بيتخزن مع الكود للترحيب بس.

/** مفتاح الإعداد: CODES_ENABLED="0" بيوقف التوليد فورًا (الصفحة والـAPI)، وأي قيمة تانية أو غيابه = شغال. */
export function codesEnabled(env) {
  const v = env && env.CODES_ENABLED;
  if (v === undefined || v === null) return true;
  const t = String(v).trim().toLowerCase();
  return !(t === "0" || t === "false" || t === "off" || t === "no");
}

export const CODES_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbxsWBTj0Ka2R4S2aTs_--oL6YRth26AW2a2Vn_V7bUSGWpGRi08eUV416rynjAtFWowmA/exec";

const TIMEOUT_MS = 12000;
const WINDOW_MS = 6 * 60 * 60 * 1000;
const MAX_CODES = 3;

/** نداء واحد لجوجل. بيرجع كائن الرد، أو {ok:false,error:"busy"} لو اتأخر أو فشل. */
export async function generateCode(note, env = null) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    // مفتاح نقطة التوليد جاي من secret على السيرفر (CODES_KEY) — مش في الكود ولا في الريبو.
    const genKey = String((env && env.CODES_KEY) || "").trim();
    const url =
      CODES_ENDPOINT +
      "?action=code&k=" +
      encodeURIComponent(genKey) +
      "&note=" +
      encodeURIComponent(String(note || "").slice(0, 40)) +
      "&t=" +
      Date.now();
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { accept: "application/json" },
    });
    if (!res.ok) return { ok: false, error: "busy" };
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") return { ok: false, error: "busy" };
    return data;
  } catch {
    return { ok: false, error: "busy" };
  } finally {
    clearTimeout(timer);
  }
}

/** تسخين صامت للسكريبت عشان مفيش cold start بيوصل للمستخدم. من غير action، فمش بياخد كود. */
export async function warmCodes() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    await fetch(CODES_ENDPOINT + "?warm=1&t=" + Date.now(), { signal: ctrl.signal });
    clearTimeout(timer);
  } catch {}
}

// جدول عدّاد لكل جهاز: أوقات آخر الأكواد + آخر كود واسمه.
let tableReady = false;
async function ensureTable(env) {
  if (tableReady || !env || !env.DB) return;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS bot_device_codes (dev_key TEXT PRIMARY KEY, stamps TEXT NOT NULL, last_code TEXT, last_name TEXT, updated_at TEXT NOT NULL)"
    ).run();
    tableReady = true;
  } catch {}
}

// نفس الضغطة مرتين في نفس اللحظة (دبل كليك) بتاخد نفس الكود بدل ما تستهلك من السقف.
const inflight = new Map();

/** يرجّع {status, body} جاهز للمتصفح. */
export async function handleCode(request, url, env) {
  const note = String(url.searchParams.get("note") || "").trim().slice(0, 40);
  const dev = String(url.searchParams.get("d") || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 64);
  const ip = request.headers.get("cf-connecting-ip") || "anon";
  // الحد الأساسي مربوط بالـ IP (السيرفر هو اللي بيحدده)، والجهاز عامل مساعد بس.
  // قبل كده كان الجهاز لوحده، فأي حد يغيّر أو يشيل الـ d بياخد كود جديد كل مرة.
  const ipKey = "ip:" + ip;
  const devKey = dev ? "dev:" + dev : ipKey;
  // سقف الـ IP أعلى من سقف الجهاز عشان الشبكات المشتركة (موبايل) ما تتقفلش،
  // بس لسه بيمنع إن حد يلفّ على السقف بتغيير الـ d.
  const IP_MAX_CODES = MAX_CODES * 3;
  const IP_BURST_MAX = 3;
  const IP_BURST_MS = 10 * 60 * 1000;

  const prev = inflight.get(ipKey);
  if (prev) return await prev.p;

  // سجل كل محاولة توليد: الـIP عندنا (Apps Script مش بيشوفه) + الاسم + الكود اللي طلع.
  const logAttempt = async (status, code = "") => {
    if (!env || !env.DB) return;
    try {
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS code_log (id TEXT PRIMARY KEY, ip TEXT, device TEXT, note TEXT, status TEXT, code TEXT, created_at TEXT NOT NULL)"
      ).run();
      await env.DB.prepare(
        "INSERT INTO code_log (id, ip, device, note, status, code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).bind("clog_" + Math.random().toString(36).slice(2) + Date.now().toString(36), String(ip).slice(0, 60), String(dev).slice(0, 64), note.slice(0, 40), String(status), String(code || "").slice(0, 40), new Date().toISOString()).run();
    } catch (e) {
      console.log("code-log-skip", String(e && e.message ? e.message : e).slice(0, 120));
    }
  };

  const p = (async () => {
    const now = Date.now();

    // قراءة العدّاد وتنضيف اللي خرج من الـ٦ ساعات.
    let stamps = [];
    let ipStamps = [];
    if (env && env.DB) {
      await ensureTable(env);
      const readStamps = async (key) => {
        try {
          const row = await env.DB.prepare("SELECT stamps FROM bot_device_codes WHERE dev_key = ?").bind(key).first();
          if (row && row.stamps) {
            const parsed = JSON.parse(row.stamps);
            if (Array.isArray(parsed)) return parsed.filter((t) => typeof t === "number" && now - t < WINDOW_MS);
          }
        } catch {}
        return [];
      };
      stamps = await readStamps(devKey);
      ipStamps = ipKey === devKey ? stamps : await readStamps(ipKey);
    }

    const limitHit = (list, max) => {
      if (list.length < max) return null;
      const oldest = Math.min.apply(null, list);
      return Math.max(60, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    };
    // دفعة سريعة من نفس الـ IP: ٣ أكواد في ١٠ دقايق بحد أقصى، حتى لو الأجهزة مختلفة.
    const burstStamps = ipStamps.filter((t) => now - t < IP_BURST_MS);
    const retry =
      (burstStamps.length >= IP_BURST_MAX ? Math.max(60, Math.ceil((Math.min.apply(null, burstStamps) + IP_BURST_MS - now) / 1000)) : null) ||
      limitHit(stamps, MAX_CODES) ||
      limitHit(ipStamps, IP_MAX_CODES);
    if (retry) {
      await logAttempt("limit");
      return { status: 429, body: { ok: false, error: "limit", retry_after_seconds: retry } };
    }

    const data = await generateCode(note, env);
    if (!data || data.ok !== true || !data.code) {
      if (data && data.ok === false) {
        return {
          status: 200,
          body: { ok: false, error: data.error || "rejected", message: data.message || "" },
        };
      }
      await logAttempt("upstream_fail");
      return { status: 503, body: { ok: false, error: "busy" } };
    }

    await logAttempt("ok", String(data.code));
    const expires = data.expires || new Date(now + (data.ttl_hours || 24) * 3600000).toISOString();
    if (env && env.DB) {
      const writeStamps = async (key, list) => {
        try {
          await env.DB.prepare(
            "INSERT INTO bot_device_codes (dev_key, stamps, last_code, last_name, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(dev_key) DO UPDATE SET stamps = excluded.stamps, last_code = excluded.last_code, last_name = excluded.last_name, updated_at = excluded.updated_at"
          )
            .bind(key, JSON.stringify(list), String(data.code), note, new Date(now).toISOString())
            .run();
        } catch {}
      };
      stamps.push(now);
      stamps = stamps.slice(-MAX_CODES);
      ipStamps.push(now);
      ipStamps = ipStamps.slice(-IP_MAX_CODES);
      await writeStamps(devKey, stamps);
      if (ipKey !== devKey) await writeStamps(ipKey, ipStamps);
    }

    return {
      status: 200,
      body: {
        ok: true,
        code: String(data.code),
        ttl_hours: data.ttl_hours || 24,
        expires,
        left: Math.max(0, MAX_CODES - stamps.length),
      },
    };
  })();

  inflight.set(devKey, { p });
  try {
    return await p;
  } finally {
    if (inflight.get(devKey) && inflight.get(devKey).p === p) inflight.delete(devKey);
  }
}
