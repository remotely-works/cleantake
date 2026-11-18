import { createChatCompletion, isUnavailable, listModels } from "@remotely-works/ai-bridge/client";
import { planning } from "../profile.mjs";

const providerSettings = {
  "ai-api-sub-bridge": env => env.CODEX_BRIDGE_URL && env.CODEX_BRIDGE_TOKEN
    && { baseURL: `${env.CODEX_BRIDGE_URL.replace(/\/$/, "")}/v1`, apiKey: env.CODEX_BRIDGE_TOKEN, timeoutMs: 200000 },
  openrouter: env => env.OPENROUTER_API_KEY
    && { baseURL: "https://openrouter.ai/api/v1", apiKey: env.OPENROUTER_API_KEY, timeoutMs: 90000,
      body: { provider: { zdr: true, data_collection: "deny", require_parameters: true } } },
};

/** Configured planning providers in fallback order. Each has name, model, reasoningEffort, and connection settings. */
export function planningProviders(env) {
  return planning.flatMap(entry => {
    const settings = providerSettings[entry.provider](env);
    return settings ? [{ ...entry, ...settings }] : [];
  });
}

const notConfigured = "No planning provider is configured. Set CODEX_BRIDGE_URL and CODEX_BRIDGE_TOKEN for ai-api-sub-bridge, or OPENROUTER_API_KEY for the fallback.";

/**
 * Reports each configured provider. The bridge is available when its /v1/models answers within
 * seven seconds; OpenRouter counts as available when its key is configured.
 */
export async function planningStatus(env, { fetcher = fetch } = {}) {
  const providers = await Promise.all(planningProviders(env).map(async provider => {
    if (provider.provider !== "ai-api-sub-bridge") return { provider: provider.provider, model: provider.model, available: true };
    try { await listModels({ ...provider, timeoutMs: 7000, fetcher }); return { provider: provider.provider, model: provider.model, available: true }; }
    catch (error) { return { provider: provider.provider, model: provider.model, available: false, error: error.message }; }
  }));
  const available = providers.find(provider => provider.available);
  if (available) return { connected: true, provider: available.provider, model: available.model, providers };
  return { connected: false, providers, error: providers.length ? `No planning provider is available: ${providers.map(p => `${p.provider} (${p.error})`).join("; ")}` : notConfigured };
}

/**
 * Requests JSON matching `schema` from each provider in order. Moves to the next provider only
 * when the current one is unavailable (unreachable, timed out, 429, or 5xx); other errors stop.
 * Returns the parsed value with usage, the provider and model that answered, and skipped providers.
 */
export async function completeJSON(prompt, schema, env, { fetcher = fetch, log = () => {} } = {}) {
  const providers = planningProviders(env);
  if (!providers.length) throw new Error(notConfigured);
  const skipped = [];
  for (const [index, provider] of providers.entries()) {
    const last = index === providers.length - 1;
    try {
      if (!last) await listModels({ ...provider, timeoutMs: 7000, fetcher });
      const completion = await createChatCompletion({
        model: provider.model, reasoning_effort: provider.reasoningEffort,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_schema", json_schema: { name: "response", strict: true, schema } },
        ...provider.body,
      }, { ...provider, fetcher });
      return { value: JSON.parse(completion.choices[0].message.content), usage: completion.usage,
        provider: provider.provider, model: completion.model, requestId: completion.id, skipped };
    } catch (error) {
      if (last || !isUnavailable(error)) throw error;
      skipped.push({ provider: provider.provider, error: error.message });
      log({ event: "planning_fallback", from: provider.provider, to: providers[index + 1].provider, detail: error.message });
    }
  }
}

/** Calls the hosted CleanTake app's fixed PR planning route rather than a generic model endpoint. */
export async function requestFilmPlan(context, { url, token, signal, fetcher = fetch } = {}) {
  if (!url || !token) throw new Error("Configure CLEANTAKE_PLANNER_URL and CLEANTAKE_PLANNER_TOKEN together.");
  let response;
  try {
    response = await fetcher(hostedEndpoint(url, "/api/plan"), {
      method: "POST", redirect: "manual", signal: signal ?? AbortSignal.timeout(330000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(context),
    });
  } catch { throw new Error("The hosted CleanTake planner is unreachable."); }
  if (!response.ok) throw new Error(`CleanTake planning failed (HTTP ${response.status}) after trying every configured provider.`);
  const result = await response.json();
  if (!result?.plan || !planning.some(entry => entry.provider === result.provider) || !result.usage) throw new Error("Invalid CleanTake planning receipt.");
  return result;
}

/** Reads planningStatus from the hosted CleanTake app. */
export async function requestPlanningStatus({ url, token, signal, fetcher = fetch } = {}) {
  let response;
  try {
    response = await fetcher(hostedEndpoint(url, "/api/bridge/status"), { redirect: "manual", signal: signal ?? AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${token}` } });
  } catch { throw new Error("The hosted CleanTake planner is unreachable."); }
  if (!response.ok) throw new Error(`The hosted CleanTake planner status failed (HTTP ${response.status}).`);
  const status = await response.json();
  if (typeof status?.connected !== "boolean" || !Array.isArray(status.providers)) throw new Error("The hosted CleanTake planner returned an invalid status.");
  return status;
}

function hostedEndpoint(url, path) {
  const endpoint = new URL(url);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash
    || (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)))) throw new Error("Use an HTTPS CleanTake planner URL.");
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}${path}`;
  return endpoint;
}
