import { plannerStatus as localStatus, requestJSON } from "../src/openrouter.mjs";

/** Hosted mode calls the CleanTake Worker's planner; local mode calls OpenRouter with OPENROUTER_API_KEY. */
export function plannerConfiguration(env = process.env) {
  if (env.CLEANTAKE_PLANNER_URL || env.CLEANTAKE_PLANNER_TOKEN) {
    if (!env.CLEANTAKE_PLANNER_URL || !env.CLEANTAKE_PLANNER_TOKEN) throw new Error("Configure CLEANTAKE_PLANNER_URL and CLEANTAKE_PLANNER_TOKEN together.");
    return { url: env.CLEANTAKE_PLANNER_URL, token: env.CLEANTAKE_PLANNER_TOKEN, hosted: true };
  }
  if (!env.OPENROUTER_API_KEY) throw new Error("Planning is not configured. Set OPENROUTER_API_KEY, or the hosted planner URL and credential. Local ChatGPT sign-in is not supported.");
  return { hosted: false };
}

export async function plannerStatus({ env = process.env, fetcher = fetch } = {}) {
  try {
    const configuration = plannerConfiguration(env);
    return configuration.hosted ? await requestPlannerStatus({ ...configuration, fetcher }) : localStatus(env);
  } catch (error) {
    return { connected: false, provider: "openrouter", error: error.message };
  }
}

export async function planJSON(prompt, schema, { env = process.env, fetcher = fetch } = {}) {
  plannerConfiguration(env);
  return requestJSON(prompt, schema, env, { fetcher });
}

function hostedEndpoint(url, path) {
  const endpoint = new URL(url);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash
    || (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)))) throw new Error("Use an HTTPS CleanTake planner URL.");
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}${path}`;
  return endpoint;
}

/** Calls the hosted CleanTake app's fixed PR planning route rather than a generic model endpoint. */
export async function requestFilmPlan(context, { url, token, signal, fetcher = fetch } = {}) {
  let response;
  try {
    response = await fetcher(hostedEndpoint(url, "/api/plan"), {
      method: "POST", redirect: "manual", signal: signal ?? AbortSignal.timeout(180000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(context),
    });
  } catch { throw new Error("The hosted CleanTake planner is unreachable."); }
  if (!response.ok) throw new Error(`CleanTake planning failed (HTTP ${response.status}).`);
  const result = await response.json();
  if (!result?.plan || result.provider !== "openrouter" || !result.usage) throw new Error("Invalid CleanTake planning receipt.");
  return result;
}

export async function requestPlannerStatus({ url, token, signal, fetcher = fetch } = {}) {
  let response;
  try {
    response = await fetcher(hostedEndpoint(url, "/api/planner/status"), { redirect: "manual", signal: signal ?? AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${token}` } });
  } catch { throw new Error("The hosted CleanTake planner is unreachable."); }
  if (!response.ok) throw new Error(`The hosted CleanTake planner status failed (HTTP ${response.status}).`);
  const status = await response.json();
  if (typeof status?.connected !== "boolean") throw new Error("The hosted CleanTake planner returned an invalid status.");
  return status;
}
