import { filmRequest, validateFilm } from "../src/film-plan.mjs";
import { readPatch } from "../src/pr-evidence.mjs";
import { bridgeConfigured, requestJSON } from "../src/bridge.mjs";
import { requestMessage } from "../src/openrouter.mjs";
import { planning, fallbackPlanning } from "../profile.mjs";
export { filmSchema } from "../src/film-plan.mjs";

const patchRange = { path: { type: "string" }, start: { type: "integer", minimum: 1 }, end: { type: "integer", minimum: 1 } };

function finish(context, inspected, film, usage, record) {
  const plan = validateFilm({ ...context, files: context.files.filter(file => inspected.has(file.path)) }, film);
  return { ...plan, usage, planning: { ...record, inspectedFiles: inspected.size, changedFiles: context.changedFiles ?? context.files.length } };
}

/**
 * The bridge returns the film directly for inline patches. Oversized diffs use its tool-free reads envelope.
 */
async function planWithBridge(context, { env, fetcher, visualEvidence, brief }) {
  const { prompt, schema, inlinePatches } = filmRequest(context, brief);
  const turn = inlinePatches ? schema : {
    type: "object", additionalProperties: false, required: ["reads"],
    properties: { reads: { type: "array", items: { type: "object", additionalProperties: false, required: ["path"], properties: patchRange } }, film: schema },
  };
  const images = visualEvidence.map(({ data }) => ({ media_type: "image/png", data }));
  const notes = [
    inlinePatches ? 'Return the film as JSON using the supplied patches.' : "To read patches, list them in reads: each entry names a path from the file index and optional inclusive, one-based start and end lines of that file's unified diff. When ready, supply film with empty reads.",
    ...(images.length ? [`The attached images are the requester-supplied screenshots, in this order: ${visualEvidence.map(({ role }) => role).join(", ")}.`] : []),
  ];
  const inspected = new Set(inlinePatches ? context.files.map(file => file.path) : []);
  const usage = { prompt_tokens: 0, completion_tokens: 0 };
  let corrections = 0;
  for (let turnIndex = 0; turnIndex < 10; turnIndex++) {
    const reply = await requestJSON([prompt, ...notes].join("\n\n"), turn, env, { fetcher, images });
    usage.prompt_tokens += (reply.usage?.input_tokens ?? 0) + (reply.usage?.cache_read_input_tokens ?? 0) + (reply.usage?.cache_creation_input_tokens ?? 0);
    usage.completion_tokens += reply.usage?.output_tokens ?? 0;
    const { reads = [], film } = inlinePatches ? { film: reply.value } : reply.value;
    if (film) {
      try {
        return finish(context, inspected, film, usage, { provider: planning.provider, model: reply.model, requestId: reply.requestId });
      } catch (error) {
        if (++corrections > 1) throw error;
        notes.push(`Correct the film data: ${error.message}`);
      }
    } else if (!reads.length) throw new Error("The planner returned without submitting a film.");
    for (const read of reads) {
      const label = `Patch ${JSON.stringify(read)}:`;
      try {
        notes.push(`${label}\n${readPatch(context.files, read)}`);
        inspected.add(read.path);
      } catch (error) { notes.push(`${label}\n${error.message}`); }
    }
  }
  throw new Error('CleanTake exceeded the patch reading budget.');
}

async function planWithOpenRouter(context, { env, fetcher, visualEvidence, brief }) {
  const { prompt, schema, inlinePatches } = filmRequest(context, brief);
  const content = visualEvidence.length ? [{ type: "text", text: prompt }, ...visualEvidence.flatMap(({ role, data }) => [
    { type: "text", text: `Requester-supplied ${role} screenshot` }, { type: "image_url", image_url: { url: `data:image/png;base64,${data}` } },
  ])] : prompt;
  const messages = [{ role: "user", content }];
  const tools = [
    ...(inlinePatches ? [] : [{ type: "function", function: { name: "read_patch", description: "Read a changed file's unified diff. Optional start and end are inclusive, one-based lines of the patch.", parameters: {
      type: "object", properties: patchRange, required: ["path"], additionalProperties: false,
    } } }]),
    { type: "function", function: { name: "finish_film", description: "Submit the film plan supported by the patches you inspected.", parameters: schema } },
  ];
  const inspected = new Set(inlinePatches ? context.files.map(file => file.path) : []);
  const pendingReads = new Map();
  let corrections = 0;
  const usage = { prompt_tokens: 0, completion_tokens: 0 };
  for (let turnIndex = 0; turnIndex < 10; turnIndex++) {
    let reply;
    try {
      reply = await requestMessage(messages, tools, env, { fetcher });
    } catch (error) {
      if (error.code !== "context_length_exceeded" || !pendingReads.size) throw error;
      for (const [response, path] of pendingReads) {
        response.content = `The requested batch exceeded the provider context window. Read a smaller range of ${path}.`;
      }
      pendingReads.clear();
      continue;
    }
    for (const path of pendingReads.values()) inspected.add(path);
    pendingReads.clear();
    usage.prompt_tokens += reply.usage?.prompt_tokens ?? 0;
    usage.completion_tokens += reply.usage?.completion_tokens ?? 0;
    const calls = reply.message.tool_calls;
    if (!calls?.length) throw new Error("The planner returned without submitting a film.");
    messages.push(reply.message);
    for (const call of calls) {
      const response = { role: "tool", tool_call_id: call.id, content: "" };
      try {
        const args = JSON.parse(call.function.arguments);
        if (call.function.name === "finish_film") {
          return finish(context, inspected, args, usage, { provider: fallbackPlanning.provider, model: reply.model, requestId: reply.requestId });
        }
        if (inlinePatches || call.function.name !== "read_patch") throw new Error("Choose read_patch or finish_film.");
        response.content = readPatch(context.files, args);
        pendingReads.set(response, args.path);
      } catch (error) {
        if (call.function.name === 'finish_film' && ++corrections > 1) throw error;
        response.content = error instanceof SyntaxError ? "Supply valid JSON arguments." : error.message;
      }
      messages.push(response);
    }
  }
  throw new Error('CleanTake exceeded the patch reading budget.');
}

/**
 * Plans the film with Opus on the Claude subscription bridge. OpenRouter plans it only when the bridge
 * is not configured or fails and OPENROUTER_API_KEY is set. Each visualEvidence item is { role, data },
 * where data is a base64 PNG.
 */
export async function planFilm(context, { env = process.env, fetcher, visualEvidence = [], brief } = {}) {
  const options = { env, fetcher, visualEvidence, brief };
  if (env.CLEANTAKE_REPLAY_MODEL && (env.JOB || env.CLEANTAKE_REPLAY_MODEL !== 'gpt-6.3-astra' || !bridgeConfigured(env))) {
    throw new Error('Astra comparison requires a private local replay with a configured bridge.');
  }
  if (!bridgeConfigured(env)) {
    if (!env.OPENROUTER_API_KEY) throw new Error("Planning is not configured. Set BRIDGE_URL and BRIDGE_TOKEN, or OPENROUTER_API_KEY.");
    return planWithOpenRouter(context, options);
  }
  try {
    return await planWithBridge(context, options);
  } catch (error) {
    if (env.CLEANTAKE_REPLAY_MODEL || error.code !== "bridge_unavailable" || !env.OPENROUTER_API_KEY) throw error;
    console.error(`Cleantake planner: ${error.message} Planning with OpenRouter instead.`);
    return planWithOpenRouter(context, options);
  }
}
