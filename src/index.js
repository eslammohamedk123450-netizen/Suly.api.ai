import { handleWeb } from "./routes/web.js";
import { handleApi } from "./routes/api.js";
import { handleAuth } from "./auth/index.js";
import { json } from "./lib/http.js";
import { APP_NAME, BRAND } from "./config.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/v1/")) return await handleApi(request, env, url);
      const authResponse = await handleAuth(request, env, url);
      if (authResponse) return authResponse;
      if (url.pathname === "/healthz") return json({ ok: true, app: APP_NAME, brand: BRAND });
      return await handleWeb(request, env, url);
    } catch (err) {
      console.error("unhandled", err && err.stack ? err.stack : err);
      return json({ error: { message: "خطأ داخلي في السيرفر.", type: "server_error" } }, 500);
    }
  },
};
