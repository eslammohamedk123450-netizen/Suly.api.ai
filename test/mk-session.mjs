import fs from "node:fs";
import { signSession } from "../src/lib/auth.js";
const secret = fs.readFileSync(".session_secret", "utf8").trim();
const uid = process.argv[2];
const cookie = "suly_session=" + (await signSession(secret, uid));
fs.writeFileSync("/tmp/.demo_cookie", cookie);
console.log("cookie minted for", uid);
