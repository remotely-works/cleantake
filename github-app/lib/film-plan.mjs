import { codexJSON } from "./runtime.mjs";
import { filmRequest, validateFilm } from "../src/film-plan.mjs";
import { requestFilmPlan } from "../src/codex-bridge.mjs";
export { filmSchema } from "../src/film-plan.mjs";

export async function planFilm(context) {
  if (process.env.CLEANTAKE_PLANNER_URL || process.env.CLEANTAKE_PLANNER_TOKEN) {
    const result = await requestFilmPlan(context, { url: process.env.CLEANTAKE_PLANNER_URL, token: process.env.CLEANTAKE_PLANNER_TOKEN });
    return { ...validateFilm(context, result.plan), usage: result.usage,
      planning: { requestId: result.requestId, authentication: result.authentication, model: result.model } };
  }
  const { prompt, schema } = filmRequest(context);
  const result = await codexJSON(prompt, schema);
  const plan = validateFilm(context, result.value);
  return { ...plan, usage: result.usage };
}
