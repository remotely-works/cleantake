import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { acquire, release, listProjects, registerProject, recordExport, uid, now, json, meta } from "../../clean_video_editor/lib/editor/storage.mjs";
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
  if (!await json(meta(project, "export.json"))) {
    const run = { id: uid(), kind: "pr-import", status: "working", at: now(), pid: process.pid };
    await acquire(project, run);
    let status = "failed";
    try {
      if (await matchesRenderedSource(receipt)) {
        const current = await json(meta(project, "current.json"));
        await recordExport(project, receipt.video, current.id);
      }
      status = "completed";
    } finally { await release(project, { ...run, status, endedAt: now() }); }
  }
  return { ...receipt, editorProjectId: project.id, editorUrl: editorLink(project.id) };
}
