import { createInterface } from "node:readline";
import { getProject, runState } from "../lib/editor/storage.mjs";
import { inspectOperations } from "../lib/editor/operations.mjs";
import { applyCommand } from "../lib/editor/commands.mjs";
console.log = (...values) => process.stderr.write(values.join(" ") + "\n");
console.warn = console.log;
const argument = (name) => process.argv[process.argv.indexOf(name) + 1];
const project = await getProject(argument("--project"));
const runId = argument("--run");
const string = { type: "string" }, number = { type: "number" };
const target = { revision: string, targetId: string };
const definitions = [
  ["inspect_project", "Read fresh source revision, exact text, audio values, caption tracks and stable target IDs.", {}, [], null],
  ["set_subtitles_visibility", "Show or hide spoken captions without changing words or timing.", { revision: string, enabled: { type: "boolean" }, targetIds: { type: "array", items: string } }, ["revision", "enabled"], "subtitles.visibility"],
  ["set_subtitle_style", "Apply the clean, boxed or bold caption preset. Refuses incompatible animated caption styling.", { revision: string, style: { type: "string", enum: ["clean", "boxed", "bold"] }, targetIds: { type: "array", items: string } }, ["revision", "style"], "subtitles.style"],
  ["replace_text", "Replace one plain text target. Supply its exact expectedText from inspect_project. Preserves all timing and other content.", { ...target, expectedText: string, text: string }, ["revision", "targetId", "expectedText", "text"], "text.replace"],
  ["set_audio", "Set linear audio gain (0 is muted, 1 is unchanged, max 3.98) and/or fade durations in seconds. Refuses automation conflicts.", { ...target, volume: number, fadeIn: number, fadeOut: number }, ["revision", "targetId"], "audio.set"],
  ["move_clip", "Move a clip within its scene and to an existing compatible track. Preserves media in-point and moves its known animation.", { ...target, start: number, duration: number, track: { type: "integer" } }, ["revision", "targetId", "start", "duration", "track"], "clip.move"],
  ["trim_clip", "Trim clip edges within its scene, updating the media in-point. This does not ripple later scenes.", { ...target, start: number, duration: number, track: { type: "integer" } }, ["revision", "targetId", "start", "duration", "track"], "clip.trim"],
];
async function handle(request) {
  if (request.method === "initialize") return { protocolVersion: request.params?.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "clean-video-project", version: "1.0.0" } };
  if (request.method === "ping") return {};
  if (request.method === "tools/list") return { tools: definitions.map(([name, description, properties, required]) => ({ name, description, inputSchema: { type: "object", properties, required, additionalProperties: false }, annotations: { readOnlyHint: name === "inspect_project", destructiveHint: false, openWorldHint: false } })) };
  if (request.method !== "tools/call") throw new Error("Unknown method");
  const run = await runState(project);
  if (run?.id !== runId || !["starting", "working"].includes(run.status)) throw new Error("This editing turn is no longer active");
  const definition = definitions.find(([name]) => name === request.params.name);
  if (!definition) throw new Error("Unknown project tool");
  let result;
  try {
    if (definition[0] === "inspect_project") result = await inspectOperations(project);
    else {
      if (run.mode === "ask") throw Object.assign(new Error("Ask mode cannot change the project"), { code: "READ_ONLY" });
      result = await applyCommand(project, { ...request.params.arguments, type: definition[4], request: run.text }, { run, recover: false });
    }
    return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
  } catch (error) {
    result = { error: error.message, code: error.code || "EXECUTION_FAILED", diagnostics: error.details, restored: true, next: "Read the diagnostics and inspect_project. Do not repeat unchanged inputs. Repair supported project source or ask a focused question; never change editor code or protected choices." };
    return { isError: true, content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
  }
}
for await (const line of createInterface({ input: process.stdin })) {
  let request;
  try {
    request = JSON.parse(line);
    if (request.id === undefined) continue;
    const result = await handle(request);
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }) + "\n");
  } catch (error) {
    if (request?.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, error: { code: -32603, message: error.message } }) + "\n");
  }
}
