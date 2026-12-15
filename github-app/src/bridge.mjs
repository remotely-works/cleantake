import { planning } from "../profile.mjs";

const busyAttempts = 36;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const unavailable = message => Object.assign(new Error(message), { code: "bridge_unavailable" });

export const bridgeConfigured = env => Boolean(env.BRIDGE_URL && env.BRIDGE_TOKEN);

/**
 * Asks the host's Claude subscription through ai-api-sub-bridge for one JSON object matching schema.
 * Waits while the single-request bridge is busy. Every failure carries code "bridge_unavailable".
 */
export async function requestJSON(prompt, schema, env, { fetcher = fetch, images = [], wait = pause } = {}) {
  if (!bridgeConfigured(env)) throw unavailable("Planning is not configured. Set BRIDGE_URL and BRIDGE_TOKEN.");
  const endpoint = new URL(env.BRIDGE_URL);
  if (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname))) {
    throw unavailable("Use an HTTPS bridge URL.");
  }
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}/ask`;
  const replay = !env.JOB && env.CLEANTAKE_REPLAY_MODEL === 'gpt-6.3-astra';
  const route = replay ? { provider: 'codex', harness: 'pi' } : { provider: 'claude' };
  const body = JSON.stringify({ ...route, prompt, schema, reasoning_effort: planning.reasoningEffort, ...(images.length ? { images } : {}) });
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await fetcher(endpoint, {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(240000),
        headers: { Authorization: `Bearer ${env.BRIDGE_TOKEN}`, "Content-Type": "application/json", "User-Agent": "cleantake-github-app" }, body,
      });
    } catch { throw unavailable("The planning bridge is unreachable or timed out."); }
    if (response.status >= 300 && response.status < 400) throw unavailable(`The planning bridge returned a redirect (HTTP ${response.status}).`);
    let result;
    try { result = await response.json(); } catch { throw unavailable(`The planning bridge returned invalid JSON (HTTP ${response.status}).`); }
    const code = /^[a-z_]{1,40}$/.test(String(result?.error?.code ?? "")) ? result.error.code : "upstream_error";
    if (response.status === 429 && code === "busy" && attempt < busyAttempts) { await wait(5000); continue; }
    if (!response.ok) throw unavailable(`The planning bridge failed (HTTP ${response.status}, ${code}).`);
    const value = result?.value;
    const authorized = replay
      ? result?.provider === 'codex' && result.harness === 'pi' && result.authentication === 'codex-chatgpt' && result.model === 'gpt-6.3-astra'
      : result?.authentication === 'claude-code-subscription' && result.model === planning.model && (result.harness ?? 'native') === 'native';
    if (!authorized || !value || typeof value !== "object" || Array.isArray(value)) {
      throw unavailable("The planning bridge returned an invalid subscription receipt.");
    }
    return { value, usage: result.usage, model: result.model, requestId: result.request_id };
  }
}
