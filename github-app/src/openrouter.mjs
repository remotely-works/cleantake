import { planning } from "../profile.mjs";

/**
 * Requests JSON matching `schema` from OpenRouter with zero data retention. Throws when the key is
 * missing or the request fails; error messages never include upstream response text.
 */
export async function requestJSON(prompt, schema, env, { fetcher = fetch } = {}) {
  if (!env.OPENROUTER_API_KEY) throw new Error("Planning is not configured. Set OPENROUTER_API_KEY.");
  let response;
  try {
    response = await fetcher("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(120000),
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: planning.model, reasoning_effort: planning.reasoningEffort,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_schema", json_schema: { name: "response", strict: true, schema } },
        provider: { zdr: true, data_collection: "deny", require_parameters: true },
      }),
    });
  } catch { throw new Error("OpenRouter is unreachable or timed out."); }
  if (response.status >= 300 && response.status < 400) throw new Error(`OpenRouter returned a redirect (HTTP ${response.status}).`);
  let result;
  try { result = await response.json(); } catch { throw new Error(`OpenRouter returned invalid JSON (HTTP ${response.status}).`); }
  const content = result?.choices?.[0]?.message?.content;
  if (!response.ok || result.error || typeof content !== "string") {
    const code = /^\w{1,40}$/.test(String(result?.error?.code ?? "")) ? `, ${result.error.code}` : "";
    throw new Error(`OpenRouter planning failed (HTTP ${response.status}${code}).`);
  }
  return { value: JSON.parse(content), usage: result.usage, provider: "openrouter", model: result.model, requestId: result.id };
}

export function plannerStatus(env) {
  return env.OPENROUTER_API_KEY
    ? { connected: true, provider: "openrouter", model: planning.model }
    : { connected: false, provider: "openrouter", error: "Planning is not configured. Set OPENROUTER_API_KEY." };
}
