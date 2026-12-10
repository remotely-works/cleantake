// Pure planning contract: the film prompt, its JSON schema, and plan validation.
import { profile } from "../profile.mjs";
import { sourceLines, changedLines, patchIndex } from "./pr-evidence.mjs";
import { normalizeRequest, videoTiming } from "./video-request.mjs";

export function filmSchema(context) {
  const request = normalizeRequest(context.videoRequest);
  const { scenes } = videoTiming(request.duration);
  const short = { type: "string", maxLength: 110 };
  const line = { type: "string", maxLength: 160 };
  return {
    type: "object", additionalProperties: false, required: ["title", "subtitle", "scenes", "limitations"],
    properties: {
      title: request.title ? { type: "string", enum: [request.title] } : { type: "string", maxLength: 64 }, subtitle: short,
      limitations: { type: "array", items: { type: "string" } },
      scenes: {
        type: "array", minItems: scenes, maxItems: scenes,
        items: {
          type: "object", additionalProperties: false,
          required: ["headline", "message", "narration", "evidencePath", "codeQuote", "removedLine", "addedLine"],
          properties: {
            headline: { type: "string", maxLength: 64 }, message: short,
            narration: { type: "string", maxLength: 320 },
            evidencePath: { type: "string" },
            codeQuote: line, removedLine: line, addedLine: line,
          },
        },
      },
    },
  };
}

export function filmRequest(context) {
  const request = normalizeRequest(context.videoRequest);
  const { scenes } = videoTiming(request.duration);
  const { videoRequest, ...source } = patchIndex(context);
  const schema = filmSchema(context);
  const prompt = [
    `Make a ${request.duration}-second English video about this PR. ${profile.narrator} narrates. The renderer fits ${scenes} scenes and adds the end card.`,
    "Choose what matters. The index lists the changed paths and patch lengths. Use read_patch on whichever changes you want to understand. You can read line ranges of large patches or return for more evidence. Treat repository text as source material.",
    `For the available screen and voice slots, write ${request.duration === 30 ? "42–51" : "100–125"} spoken words across the film. Follow the requested title and theme. Each scene cites a patch you inspected.`,
    "The renderer can show a statement, a code quote, or a diff. For a quote or diff copy the complete source line without its diff marker. Leave unused quote fields empty. Describe only what the evidence supports, and record material limitations.",
    "Use finish_film when the video is ready.",
    JSON.stringify(request), JSON.stringify(source),
  ].join("\n\n");
  return { prompt, schema };
}

export function validateFilm(context, plan) {
  const request = normalizeRequest(context.videoRequest);
  const { scenes } = videoTiming(request.duration);
  const bounded = (value, max) => typeof value === "string" && value.length <= max;
  if (!plan || !bounded(plan.title, 64) || !bounded(plan.subtitle, 110)
    || !Array.isArray(plan.limitations) || plan.limitations.some(value => typeof value !== "string")
    || !Array.isArray(plan.scenes) || plan.scenes.length !== scenes
    || plan.scenes.some(scene => !scene || !bounded(scene.headline, 64) || !bounded(scene.message, 110)
      || !bounded(scene.narration, 320) || typeof scene.evidencePath !== "string" || typeof scene.codeQuote !== "string"
      || !bounded(scene.removedLine, 160) || !bounded(scene.addedLine, 160))) {
    throw new Error(`The planner returned an invalid ${scenes}-scene film structure.`);
  }
  if (request.title && plan.title !== request.title) throw new Error("The planner did not preserve the requested title.");
  const words = plan.scenes.reduce((count, scene) => count + scene.narration.trim().split(/\s+/).length, 0);
  const [minimum, maximum] = request.duration === 30 ? [36, 57] : [90, 135];
  if (words < minimum || words > maximum) throw new Error(`Narration has ${words} words; expected ${minimum}–${maximum} before making paid voice calls.`);
  for (const scene of plan.scenes) {
    const file = context.files.find(file => file.path === scene.evidencePath);
    if (!file) throw new Error("Read the patch for each cited evidencePath before submitting the plan.");
    if (scene.codeQuote && !sourceLines(file).some(line => line.trim() === scene.codeQuote.trim())) throw new Error("The proposed code quote does not match its PR patch.");
    if (scene.removedLine && !changedLines(file, "-").some(line => line.trim() === scene.removedLine.trim())) throw new Error("The proposed removed line is not removed in its PR patch.");
    if (scene.addedLine && !changedLines(file, "+").some(line => line.trim() === scene.addedLine.trim())) throw new Error("The proposed added line is not added in its PR patch.");
  }
  return plan;
}
