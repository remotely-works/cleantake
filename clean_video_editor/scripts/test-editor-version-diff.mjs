import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, api } from "../lib/editor/api.mjs";
import { versionDiff } from "../lib/editor/version-diff.mjs";
import { acquire, release, checkpoint, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";

const project = await createProject("Source review");
const source = path.join(project.directory, "index.html");
const run = { id: uid(), status: "working", pid: process.pid };
await acquire(project, run);
try {
  let html = await readFile(source, "utf8");
  html = html.replace("</head>", '<link rel="stylesheet" href="styles.css"></head>').replace("</body>", '<script>window.reviewSetting=1;</script></body>');
  await writeFile(source, html);
  await writeFile(path.join(project.directory, "styles.css"), "#main-title{font-size:120px} .missing{color:red}");
  await checkpoint(project, "Baseline");
  const identical = await checkpoint(project, "Same source");
  assert.deepEqual((await versionDiff(project, identical.id)).changes, []);
  const updated = html.replace(">Source review<", ">A focused revision<")
    .replace('data-duration="16"', 'data-duration="14"')
    .replace('data-duration="8"', 'data-duration="6"')
    .replace('data-start="8"', 'data-start="6"')
    .replace('data-name="Main title" data-start="0" data-duration="8" data-track-index="1"', 'data-name="Main title" data-start="0" data-duration="6" data-track-index="2" style="color:purple"')
    .replace(/<p id="subtitle"[\s\S]*?<\/p>/, '<h2 id="new-title" data-name="New label" data-start="0" data-duration="6" data-track-index="3">New label</h2>')
    .replace('duration:.7', 'duration:.9').replace('reviewSetting=1', 'reviewSetting=2');
  await writeFile(source, updated);
  await writeFile(path.join(project.directory, "styles.css"), "#main-title{font-size:110px} .missing{color:blue}");
  const version = await checkpoint(project, "A misleading label is not a change summary");
  const diff = await versionDiff(project, version.id);
  const title = diff.changes.find((change) => change.id === "layer:opening:main-title");
  assert.equal(title.status, "modified");
  assert.notEqual(title.before.id, title.after.id);
  assert(title.properties.some((item) => item.property === "text" && item.after === "A focused revision"));
  assert(title.properties.some((item) => item.label === "Font size" && item.after === "110px"));
  assert(title.properties.some((item) => item.property === "data-track-index" && item.after === "2"));
  assert(title.properties.some((item) => item.label === "Animation duration" && item.after === "0.9"));
  assert(title.properties.some((item) => item.source.file === "styles.css"));
  assert(diff.changes.some((item) => item.id === "layer:opening:subtitle" && item.status === "removed"));
  assert(diff.changes.some((item) => item.id === "layer:opening:new-title" && item.status === "added"));
  assert(diff.changes.some((item) => item.id === "scene:closing" && item.properties.some((property) => property.property === "data-start")));
  assert(diff.changes.some((item) => item.id === "file:index.html"));
  assert(diff.changes.some((item) => item.id === "file:styles.css"));
  assert.equal(title.before.source.file, "index.html");
  assert(diff.files.every((file) => file.patch?.includes("@@")));
  assert(!JSON.stringify(diff).includes("misleading"));
  assert.equal(await readFile(source, "utf8"), updated);
  assert.deepEqual(await versionDiff(project, version.id), diff);
  const response = await api(new Request(`http://localhost/api/editor/projects/${project.id}/checkpoints/${version.id}/changes`));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), diff);
  await assert.rejects(versionDiff(project, "../outside"), /Invalid version/);
  console.log("PASS immutable source diffs, stable source identities, CSS attribution, HyperFrames animation attribution, added/removed layers, ripple timing, unknown-source fallback, raw patches and cached API");
} finally {
  await release(project, { ...run, status: "completed" });
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
