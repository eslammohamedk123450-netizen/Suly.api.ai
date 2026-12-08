// تنضيف chunk الستريم الجاي من المزوّد قبل ما يتبعت للعميل.
// المزوّدين بيرجّعوا حقول زيادة جوه delta (reasoning_content / reasoning / thinking / reasoning_details)
// ولو عدّت زي ما هي، العميل بيعرضها كأنها جزء من الرد. هنا بنسمح بحقول قليلة معروفة بس.

const ALLOWED_DELTA = ["role", "tool_calls"];
const ALLOWED_TOP = ["id", "object", "created", "model", "choices", "usage"];

/** بيرجّع chunk نضيف، أو null لو مفيش حاجة تستاهل تتبعت. */
export function cleanStreamChunk(parsed, modelName) {
  if (!parsed || typeof parsed !== "object") return null;
  const choice = Array.isArray(parsed.choices) ? parsed.choices[0] : null;
  const srcDelta = choice && choice.delta && typeof choice.delta === "object" ? choice.delta : null;

  const delta = {};
  if (srcDelta) {
    for (const k of ALLOWED_DELTA) {
      if (srcDelta[k] !== undefined && srcDelta[k] !== null) delta[k] = srcDelta[k];
    }
  }
  const finish = choice ? choice.finish_reason || null : null;
  const hasDelta = Object.keys(delta).length > 0;
  if (!hasDelta && !finish && !parsed.usage) return null;

  const out = {};
  for (const k of ALLOWED_TOP) {
    if (k === "choices") continue;
    if (parsed[k] !== undefined && parsed[k] !== null) out[k] = parsed[k];
  }
  out.model = modelName || out.model;
  if (!out.object) out.object = "chat.completion.chunk";
  if (choice) out.choices = [{ index: 0, delta, finish_reason: finish }];
  return out;
}

/** أي حقل تفكير/داخلي لازم يتشال من رسالة كاملة (المسار غير المتدفق). */
export function stripInternalMessage(message) {
  if (!message || typeof message !== "object") return message;
  const out = { role: message.role || "assistant" };
  if (message.content !== undefined) out.content = message.content;
  if (Array.isArray(message.tool_calls) && message.tool_calls.length) out.tool_calls = message.tool_calls;
  if (message.name) out.name = message.name;
  if (message.refusal) out.refusal = message.refusal;
  return out;
}
