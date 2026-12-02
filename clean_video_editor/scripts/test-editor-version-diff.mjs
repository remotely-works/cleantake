import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, api } from "../lib/editor/api.mjs";
import { versionDiff } from "../lib/editor/version-diff.mjs";
import { acquire, release, checkpoint, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";

const project = await createProject("Source review");
const sceneFile = path.join(project.directory, "scenes/opening.html");
const planFile = path.join(project.directory, "edit/shot-plan.json");
const run = { id: uid(), status: "working", pid: process.pid };
await acquire(project, run);
try {
  const html = await readFile(sceneFile, "utf8");
  const planText = await readFile(planFile, "utf8");
  await checkpoint(project, "Baseline");
  const identical = await checkpoint(project, "Same source");
  assert.deepEqual((await versionDiff(project, identical.id)).changes, []);

  const updatedHtml = html
    .replace(">Source review<", ">A focused revision<")
    .replace(/<p id="subtitle"[\s\S]*?<\/p>/, '<h2 id="new-title" data-name="New label">New label</h2>');
  const updatedPlan = JSON.parse(planText);
  updatedPlan.scenes[0].duration = 180;
  await writeFile(sceneFile, updatedHtml);
  await writeFile(planFile, JSON.stringify(updatedPlan, null, 2) + "\n");
  await writeFile(path.join(project.directory, "page/styles.css"), (await readFile(path.join(project.directory, "page/styles.css"), "utf8")) + "\nh1{font-size:110px}\n");

  const version = await checkpoint(project, "A misleading label is not a change summary");
  const diff = await versionDiff(project, version.id);
  const title = diff.changes.find((change) => change.id === "layer:opening:opening/main-title");
  assert.equal(title.status, "modified");
  assert(title.properties.some((item) => item.property === "text" && item.after === "A focused revision"));
  assert(diff.changes.some((item) => item.id === "layer:opening:opening/subtitle" && item.status === "removed"));
  assert(diff.changes.some((item) => item.id === "layer:opening:opening/new-title" && item.status === "added"));
  assert(diff.changes.some((item) => item.id === "scene:closing" && item.properties.some((property) => property.property === "start")));
  assert(diff.changes.some((item) => item.id === "file:page/styles.css"));
  assert.equal(title.before.source.file, "scenes/opening.html");
  assert(diff.files.every((file) => file.patch?.includes("@@")));
  assert(!JSON.stringify(diff).includes("misleading"));
  assert.equal(await readFile(sceneFile, "utf8"), updatedHtml);
  assert.deepEqual(await versionDiff(project, version.id), diff);

  const response = await api(new Request(`http://localhost/api/editor/projects/${project.id}/checkpoints/${version.id}/changes`));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), diff);
  await assert.rejects(versionDiff(project, "../outside"), /Invalid version/);
  console.log("PASS immutable Nanoframes source diffs, added/removed layers, ripple timing, raw patches and cached API");
} finally {
  await release(project, { ...run, status: "completed" });
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
