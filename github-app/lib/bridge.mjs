import { completeJSON, planningProviders, planningStatus, requestPlanningStatus } from "../src/planning-providers.mjs";

export function bridgeConfiguration(env = process.env) {
  if (env.CLEANTAKE_PLANNER_URL || env.CLEANTAKE_PLANNER_TOKEN) {
    if (!env.CLEANTAKE_PLANNER_URL || !env.CLEANTAKE_PLANNER_TOKEN) throw new Error("Configure CLEANTAKE_PLANNER_URL and CLEANTAKE_PLANNER_TOKEN together. No local fallback is available.");
    return { url: env.CLEANTAKE_PLANNER_URL, token: env.CLEANTAKE_PLANNER_TOKEN, hosted: true };
  }
  return directBridgeConfiguration(env);
}

export function directBridgeConfiguration(env = process.env) {
  if (!planningProviders(env).length) throw new Error("Planning is not configured. Set CODEX_BRIDGE_URL and CODEX_BRIDGE_TOKEN for ai-api-sub-bridge, OPENROUTER_API_KEY for the fallback, or the hosted planner URL and credential. Local ChatGPT sign-in is not supported.");
  return { hosted: false };
}

export async function bridgeStatus({ env = process.env, fetcher = fetch } = {}) {
  try {
    const configuration = bridgeConfiguration(env);
    const status = configuration.hosted ? await requestPlanningStatus({ ...configuration, fetcher }) : await planningStatus(env, { fetcher });
    return { ...status, remote: true };
  } catch (error) {
    return { connected: false, providers: [], remote: true, error: error.message };
  }
}

export async function bridgeJSON(prompt, schema, { env = process.env, fetcher = fetch } = {}) {
  directBridgeConfiguration(env);
  return completeJSON(prompt, schema, env, { fetcher });
}
