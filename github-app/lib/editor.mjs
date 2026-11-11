import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { attachRender, listProjects, registerProject, json, meta } from "../../clean_video_editor/lib/editor/storage.mjs";
import { editorLink } from "../editor-link.mjs";

async function matchesRenderedSource(receipt) {
  const batch = JSON.parse(await readFile(join(receipt.project, "history/batches", receipt.batch, "batch.json"), "utf8"));
  const sources = Object.entries(batch.source_files).filter(([file]) => file === "index.html" || /^(compositions|styles|assets|audio|captions)\//.test(file));
  if (!sources.some(([file]) => file === "index.html")) return false;
  for (const [file, hash] of sources) {
    try {
      if (createHash("sha256").update(await readFile(join(receipt.project, file))).digest("hex") !== hash) return false;
    } catch (error) { if (error.code === "ENOENT") return false; throw error; }
  }
  return true;
}

export async function connectEditor(receipt) {
  const directory = await realpath(receipt.project);
  const existing = (await listProjects()).find((project) => project.directory === directory);
  const project = existing || await registerProject(directory, `PR #${receipt.number} · ${receipt.title}`);
  if (!await json(meta(project, "export.json")) && await matchesRenderedSource(receipt)) await attachRender(project, receipt.video);
  return { ...receipt, editorProjectId: project.id, editorUrl: editorLink(project.id) };
}
