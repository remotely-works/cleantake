export { requestCodexJSON } from "@remotely-works/ai-bridge/client";

/** Use the hosted CleanTake app's fixed PR planning route, rather than a generic model endpoint. */
export async function requestFilmPlan(context, { url, token, signal, fetcher = fetch } = {}) {
  if (!url || !token) throw new Error('Configure CLEANTAKE_PLANNER_URL and CLEANTAKE_PLANNER_TOKEN together.');
  const endpoint = new URL(url);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash
    || (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)))) throw new Error('Use an HTTPS CleanTake planner URL.');
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/api/plan`;
  const response = await fetcher(endpoint, {
    method: 'POST', redirect: 'manual', signal: signal ?? AbortSignal.timeout(270000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(context),
  });
  if (!response.ok) throw new Error(`CleanTake planning failed (HTTP ${response.status}). No local or API fallback was attempted.`);
  const result = await response.json();
  if (!result?.plan || result.authentication !== 'codex-chatgpt' || !result.usage) throw new Error('Invalid CleanTake planning receipt.');
  return result;
}
