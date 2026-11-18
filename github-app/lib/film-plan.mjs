import { filmRequest, validateFilm } from "../src/film-plan.mjs";
import { requestJSON } from "../src/openrouter.mjs";
export { filmSchema } from "../src/film-plan.mjs";

export async function planFilm(context) {
  const { prompt, schema } = filmRequest(context);
  const result = await requestJSON(prompt, schema, process.env);
  return { ...validateFilm(context, result.value), usage: result.usage,
    planning: { requestId: result.requestId, provider: result.provider, model: result.model } };
}
