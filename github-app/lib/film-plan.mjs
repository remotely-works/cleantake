import { bridgeConfiguration, bridgeJSON } from "./bridge.mjs";
import { filmRequest, validateFilm } from "../src/film-plan.mjs";
import { requestFilmPlan } from "../src/codex-bridge.mjs";
export { filmSchema } from "../src/film-plan.mjs";

export async function planFilm(context) {
  const configuration = bridgeConfiguration();
  if (configuration.hosted) {
    const result = await requestFilmPlan(context, configuration);
    return { ...validateFilm(context, result.plan), usage: result.usage,
      planning: { requestId: result.requestId, authentication: result.authentication, model: result.model } };
  }
  const { prompt, schema } = filmRequest(context);
  const result = await bridgeJSON(prompt, schema);
  const plan = validateFilm(context, result.value);
  return { ...plan, usage: result.usage,
    planning: { requestId: result.requestId, authentication: result.authentication, model: result.model } };
}
