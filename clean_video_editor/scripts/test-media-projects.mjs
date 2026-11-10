import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { importMediaProject } from "../lib/editor/media-projects.mjs";
import { atomic, registry, listProjects, messages } from "../lib/editor/storage.mjs";
import { state } from "../lib/editor/api.mjs";
const asset = { id: 'import-test-' + Date.now(), name: "Imported video" };
const file = { name: "clip.mp4", key: "clip.mp4", mime: "video/mp4" };
const versions = [1, 2].map((n) => ({ id: `version-${n}`, name: `Version ${n}`, createdAt: `2020-01-0${n}`, status: "ready", duration: 2, width: 1280, height: 720, file: { ...file, key: `clip-${n}` } }));
let project;
try {
  const bytes = await readFile(new URL('../public/demo/gesture.mp4', import.meta.url));
  project = await importMediaProject(asset, versions, async () => bytes, [{ id: 'feedback-1', versionId: 'version-1', body: 'Opening needs breathing room', timestamp: 0.5, endTimestamp: 1, anchor: 'range', tags: ['edit'], strokes: [], attachments: [], authorId: 'maya', createdAt: '2020-01-03' }], [{id:'maya', name:'Maya Chen'}]);
  const same = await importMediaProject(asset, versions, async () => {throw new Error('Must reuse existing import');});
  assert.equal(same.id, project.id);
  assert.equal((await listProjects()).filter((item) => item.assetId === asset.id).length, 1);
  assert.notEqual(project.mediaVersions['version-1'].checkpointId, project.mediaVersions['version-2'].checkpointId);
  const current = await state(project);
  assert.equal(current.preview.duration, 2);
  assert.equal(current.preview.elements.find((item)=>item.tag==='video').source, 'assets/version-2.mp4');
  const feedback = (await messages(project)).find((item)=>item.id==='feedback-1');
  assert.equal(feedback.author, 'Maya Chen');
  assert.equal(feedback.selection.time, .5);
  assert.equal(feedback.selection.end, 1);
  assert.equal(feedback.revision, project.mediaVersions['version-1'].checkpointId);
  console.log('PASS one imported project, distinct source revisions, idempotent imports and preserved feedback context');
} finally {
  if(project) { await rm(project.directory, {recursive:true, force:true}); await atomic(path.join(registry,'projects.json'),(await listProjects()).filter((item)=>item.id!==project.id)); }
}
