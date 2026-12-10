import { fallbackPlanning as planning } from "../profile.mjs";

export async function requestMessage(messages, tools, env, { fetcher = fetch } = {}) {
  if (!env.OPENROUTER_API_KEY) throw new Error("Planning is not configured. Set OPENROUTER_API_KEY.");
  let response;
  try {
    response = await fetcher("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(120000),
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
      body: JSON.stringify({
        model: planning.model, reasoning_effort: planning.reasoningEffort,
        messages, tools,
        provider: { zdr: true, data_collection: "deny", require_parameters: true },
      }),
    });
  } catch { throw new Error("OpenRouter is unreachable or timed out."); }
  if (response.status >= 300 && response.status < 400) throw new Error(`OpenRouter returned a redirect (HTTP ${response.status}).`);
  let result;
  try { result = await response.json(); } catch { throw new Error(`OpenRouter returned invalid JSON (HTTP ${response.status}).`); }
  const message = result?.choices?.[0]?.message;
  if (!response.ok || result.error || !message) {
    if (/context[_ ]length|context window|too many tokens|prompt is too long/i.test(String(result.error?.code) + " " + String(result.error?.message))) {
      throw Object.assign(new Error("The requested evidence exceeds the model’s context window."), { code: "context_length_exceeded" });
    }
    const code = /^\w{1,40}$/.test(String(result?.error?.code ?? "")) ? `, ${result.error.code}` : "";
    throw new Error(`OpenRouter planning failed (HTTP ${response.status}${code}).`);
  }
  return { message, usage: result.usage, provider: "openrouter", model: result.model, requestId: result.id };
}
