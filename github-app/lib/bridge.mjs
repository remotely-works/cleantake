import { readBridgeStatus, requestCodexJSON } from "../src/codex-bridge.mjs";
import { planning } from "../profile.mjs";

export function bridgeConfiguration(env = process.env) {
  if (env.CLEANTAKE_PLANNER_URL || env.CLEANTAKE_PLANNER_TOKEN) {
    if (!env.CLEANTAKE_PLANNER_URL || !env.CLEANTAKE_PLANNER_TOKEN) throw new Error("Configure CLEANTAKE_PLANNER_URL and CLEANTAKE_PLANNER_TOKEN together. No local fallback is available.");
    return { url: env.CLEANTAKE_PLANNER_URL, token: env.CLEANTAKE_PLANNER_TOKEN, hosted: true };
  }
  return directBridgeConfiguration(env);
}

export function directBridgeConfiguration(env = process.env) {
  if (!env.CODEX_BRIDGE_URL || !env.CODEX_BRIDGE_TOKEN) throw new Error("ai-api-sub-bridge is not configured. Set CODEX_BRIDGE_URL and CODEX_BRIDGE_TOKEN, or the hosted planner URL and credential. Local ChatGPT sign-in is not supported.");
  return { url: env.CODEX_BRIDGE_URL, token: env.CODEX_BRIDGE_TOKEN, hosted: false };
}

export async function bridgeStatus({ env = process.env, fetcher = fetch } = {}) {
  try {
    return { ...await readBridgeStatus({ ...bridgeConfiguration(env), fetcher }), provider: "ai-api-sub-bridge", remote: true };
  } catch (error) {
    return { connected: false, provider: "ai-api-sub-bridge", remote: true, error: error.message };
  }
}

export async function bridgeJSON(prompt, schema, { env = process.env, fetcher = fetch } = {}) {
  const configuration = directBridgeConfiguration(env);
  try { return await requestCodexJSON(prompt, schema, { ...configuration, reasoningEffort: planning.reasoningEffort, fetcher }); }
  catch (error) {
    if (error.message?.startsWith("Codex bridge")) throw error;
    throw new Error("ai-api-sub-bridge request failed. Check the connection and bridge host. No local fallback is available.");
  }
}
