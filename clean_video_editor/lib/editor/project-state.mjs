import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import { meta, json, atomic, listProjects, projectFolder, engineVersion, runState, busy, messages, checkpoints } from "./storage.mjs";
import { projectWorkflows } from "./workflows.mjs";
import { projectBrief } from "./brief.mjs";
import { briefTemplates, templatesDirectory } from "./brief-templates.mjs";
import { layerNames } from "./layer-names.mjs";
import { chatHistory } from "./chat-history.mjs";
const files = ["preview.json", "run.json", "messages.jsonl", "chat-history.json", "current.json", "brief.json", "workflows.json", "layer-names.json", "project.json", "export.json", "checkpoints", "writer.lock"];
const publishing = new Map();
async function assembleState(project) {
  const run = await runState(project);
  const preview = await json(meta(project, "preview.json"), {});
  const folder = projectFolder(project);
  const siblings = (await listProjects())
    .filter((item) => !item.deletedAt && projectFolder(item).id === folder.id)
    .map((item) => ({ id: item.id, name: item.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    project: { id: project.id, name: project.name, engineVersion, folder },
    siblings,
    workflows: await projectWorkflows(project),
    preview,
    layerNames: await layerNames(project),
    run,
    busy: await busy(project),
    messages: await messages(project),
    chatHistory: await chatHistory(project),
    checkpoints: await checkpoints(project),
    current: await json(meta(project, "current.json")),
    brief: await projectBrief(project),
    templates: await briefTemplates(project),
    export: await json(meta(project, "export.json")),
  };
}
export async function state(project) {
  return await json(meta(project, "state.json")) || assembleState(project);
}
export async function stateRevision(project) {
  return await json(meta(project, "state-version.json"), { revision: null });
}
async function fingerprintOf(project) {
  const inputs = [...files.map((file) => meta(project, file)), templatesDirectory(project)];
  return JSON.stringify(await Promise.all(inputs.map(async (file) => {
    try { const info = await stat(file); return [file, info.mtimeMs, info.size]; }
    catch (error) { if (error.code === "ENOENT") return [file]; throw error; }
  })));
}
/** Rebuild the cached project state when a file it is derived from changed, or always when `force` is set; never writes a snapshot whose inputs changed while it was assembled. */
export function publishState(project, force = false) {
  if (publishing.has(project.id)) return force ? publishing.get(project.id).then(() => publishState(project, true)) : publishing.get(project.id);
  const work = (async () => {
    let fingerprint = await fingerprintOf(project);
    if (!force && (await stateRevision(project)).fingerprint === fingerprint) return;
    for (;;) {
      const snapshot = await assembleState(project);
      const after = await fingerprintOf(project);
      if (after !== fingerprint) { fingerprint = after; continue; }
      const revision = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex").slice(0, 16);
      await atomic(meta(project, "state.json"), { ...snapshot, stateRevision: revision });
      await atomic(meta(project, "state-version.json"), { revision, fingerprint });
      return;
    }
  })().finally(() => publishing.delete(project.id));
  publishing.set(project.id, work);
  return work;
}
