// اختبار تنضيف chunk الستريم: أي حقل تفكير أو حقل داخلي مايوصلش للعميل.
import { cleanStreamChunk, stripInternalMessage } from "../src/lib/chunks.js";

let pass = 0, fail = 0;
function ok(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? " :: " + extra : ""}`); }
}
const M = "suly-nova-1.0";

// ١) reasoning_content في delta بيتشال
let c = cleanStreamChunk({ id: "a", object: "chat.completion.chunk", created: 1, model: "upstream/x", choices: [{ index: 0, delta: { reasoning_content: "The user is saying hi", role: "assistant" }, finish_reason: null }] }, M);
ok("reasoning_content مش بيتبعت", c && JSON.stringify(c).indexOf("reasoning") === -1 && JSON.stringify(c).indexOf("The user is saying") === -1, JSON.stringify(c));
ok("role فضل", c?.choices?.[0]?.delta?.role === "assistant");
ok("اسم الموديل بقى اللي العميل طلبه", c?.model === M);

// ٢) حقول تفكير بأسماء تانية
for (const key of ["reasoning", "thinking", "reasoning_details", "provider_metadata"]) {
  const out = cleanStreamChunk({ choices: [{ index: 0, delta: { [key]: "secret" } }] }, M);
  ok(`${key} لوحده مش بيتبعت`, out === null, JSON.stringify(out));
}

// ٣) content لوحده مش بيتبعت من هنا (الحراسة بتبعت النص بنفسها)
ok("delta فيه content بس بيرجع null", cleanStreamChunk({ choices: [{ index: 0, delta: { content: "أهلا" } }] }, M) === null);

// ٤) tool_calls بتعدي
const tc = [{ index: 0, id: "call_1", function: { name: "f", arguments: "{}" } }];
const outTc = cleanStreamChunk({ choices: [{ index: 0, delta: { tool_calls: tc } }] }, M);
ok("tool_calls بتعدي زي ما هي", JSON.stringify(outTc?.choices?.[0]?.delta?.tool_calls) === JSON.stringify(tc));

// ٥) usage بيتحفظ
const outU = cleanStreamChunk({ choices: [], usage: { prompt_tokens: 3, completion_tokens: 4 } }, M);
ok("usage بيتحفظ", outU?.usage?.completion_tokens === 4);

// ٦) finish_reason بيتحفظ
const outF = cleanStreamChunk({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }, M);
ok("finish_reason بيتحفظ", outF?.choices?.[0]?.finish_reason === "stop" && outF.choices[0].delta && Object.keys(outF.choices[0].delta).length === 0);

// ٧) حقول على المستوى الأعلى بتتشال
const outTop = cleanStreamChunk({ id: "x", provider: "deepseek", internal_trace: "abc", choices: [{ index: 0, delta: { role: "assistant" } }] }, M);
ok("حقول المزوّد الداخلية بتتشال", !("provider" in (outTop || {})) && !("internal_trace" in (outTop || {})), JSON.stringify(outTop));

// ٨) رسالة كاملة غير متدفقة
const msg = stripInternalMessage({ role: "assistant", content: "أهلا", reasoning_content: "cot", thinking: "x" });
ok("الرسالة الكاملة منضفة", JSON.stringify(msg) === JSON.stringify({ role: "assistant", content: "أهلا" }), JSON.stringify(msg));

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
