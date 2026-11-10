export { requestCodexJSON } from "@remotely-works/ai-bridge/client";

export async function readBridgeStatus({ url, token, hosted = false, signal, fetcher = fetch } = {}) {
  if (!url || !token) throw new Error("Configure the ai-api-sub-bridge URL and credential. Local ChatGPT sign-in is not supported.");
  const endpoint = new URL(url);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash
    || (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)))) throw new Error("Use an HTTPS bridge connection URL.");
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}${hosted ? "/api/bridge/status" : "/status"}`;
  let response;
  try {
    response = await fetcher(endpoint, { redirect: "manual", signal: signal ?? AbortSignal.timeout(7000), headers: { Authorization: `Bearer ${token}` } });
  } catch { throw new Error("ai-api-sub-bridge is unreachable. Check its connection and host service. No local fallback is available."); }
  if (!response.ok) throw new Error(`ai-api-sub-bridge is unavailable (HTTP ${response.status}). Check its connection and host sign-in. No local fallback is available.`);
  let status;
  try { status = await response.json(); } catch { throw new Error("ai-api-sub-bridge returned an invalid status response."); }
  if (!status.connected || status.authentication !== "codex-chatgpt") throw new Error("ai-api-sub-bridge is not signed in. Sign in on the bridge host only.");
  return { connected: true, authentication: status.authentication, model: status.model };
}

/** Use the hosted CleanTake app's fixed PR planning route, rather than a generic model endpoint. */
export async function requestFilmPlan(context, { url, token, signal, fetcher = fetch } = {}) {
  if (!url || !token) throw new Error('Configure CLEANTAKE_PLANNER_URL and CLEANTAKE_PLANNER_TOKEN together.');
  const endpoint = new URL(url);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash
    || (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)))) throw new Error('Use an HTTPS CleanTake planner URL.');
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/api/plan`;
  let response;
  try { response = await fetcher(endpoint, {
    method: 'POST', redirect: 'manual', signal: signal ?? AbortSignal.timeout(270000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(context),
  }); } catch { throw new Error('Hosted ai-api-sub-bridge planning is unreachable. No local fallback is available.'); }
  if (!response.ok) throw new Error(`CleanTake planning failed (HTTP ${response.status}). No local or API fallback was attempted.`);
  const result = await response.json();
  if (!result?.plan || result.authentication !== 'codex-chatgpt' || !result.usage) throw new Error('Invalid CleanTake planning receipt.');
  return result;
}
