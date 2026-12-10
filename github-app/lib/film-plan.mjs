import { filmRequest, validateFilm } from "../src/film-plan.mjs";
import { readPatch } from "../src/pr-evidence.mjs";
import { requestMessage } from "../src/openrouter.mjs";
export { filmSchema } from "../src/film-plan.mjs";

export async function planFilm(context, { env = process.env, fetcher, visualEvidence = [] } = {}) {
  const { prompt, schema } = filmRequest(context);
  const content = visualEvidence.length ? [{ type: "text", text: prompt }, ...visualEvidence.flatMap(({ role, url }) => [
    { type: "text", text: `Requester-supplied ${role} screenshot` }, { type: "image_url", image_url: { url } },
  ])] : prompt;
  const messages = [{ role: "user", content }];
  const tools = [
    { type: "function", function: { name: "read_patch", description: "Read a changed file's unified diff. Optional start and end are inclusive, one-based lines of the patch.", parameters: {
      type: "object", properties: { path: { type: "string" }, start: { type: "integer", minimum: 1 }, end: { type: "integer", minimum: 1 } }, required: ["path"], additionalProperties: false,
    } } },
    { type: "function", function: { name: "finish_film", description: "Submit the film plan supported by the patches you inspected.", parameters: schema } },
  ];
  const inspected = new Set();
  const pendingReads = new Map();
  const usage = { prompt_tokens: 0, completion_tokens: 0 };
  for (;;) {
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
          const evidence = context.files.filter(file => inspected.has(file.path));
          const plan = validateFilm({ ...context, files: evidence }, args);
          return { ...plan, usage, planning: {
            provider: "openrouter", model: reply.model, requestId: reply.requestId,
            inspectedFiles: inspected.size, changedFiles: context.changedFiles ?? context.files.length,
          } };
        }
        if (call.function.name !== "read_patch") throw new Error("Choose read_patch or finish_film.");
        response.content = readPatch(context.files, args);
        pendingReads.set(response, args.path);
      } catch (error) {
        response.content = error instanceof SyntaxError ? "Supply valid JSON arguments." : error.message;
      }
      messages.push(response);
    }
  }
}
