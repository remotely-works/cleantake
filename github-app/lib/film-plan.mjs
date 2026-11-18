import { planJSON, plannerConfiguration, requestFilmPlan } from "./planner.mjs";
import { filmRequest, validateFilm } from "../src/film-plan.mjs";
export { filmSchema } from "../src/film-plan.mjs";

export async function planFilm(context) {
  const configuration = plannerConfiguration();
  if (configuration.hosted) {
    const result = await requestFilmPlan(context, configuration);
    return { ...validateFilm(context, result.plan), usage: result.usage,
      planning: { requestId: result.requestId, provider: result.provider, model: result.model } };
  }
  const { prompt, schema } = filmRequest(context);
  const result = await planJSON(prompt, schema);
  const plan = validateFilm(context, result.value);
  return { ...plan, usage: result.usage,
    planning: { requestId: result.requestId, provider: result.provider, model: result.model } };
}
