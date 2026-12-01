import assert from "node:assert/strict";
import { readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { createProject, api, state } from "../lib/editor/api.mjs";
import { atomic, listProjects, registry, meta } from "../lib/editor/storage.mjs";
import { refresh } from "../lib/editor/preview.mjs";
import { message } from "../lib/editor/storage.mjs";
import { publishState } from "../lib/editor/project-state.mjs";
const project = await createProject("Read-only snapshot");
try {
  const tracked = ["state.json", "state-version.json", "preview.json", "run.json", "current.json"];
  const stamps = () => Promise.all(tracked.map(async (file) => { try {return (await stat(meta(project,file))).mtimeMs;} catch {return null;} }));
  const before = await stamps();
  const initial = await state(project);
  for (let i=0; i<25; i++) {
    const response = await api(new Request(`http://localhost/api/editor/projects/${project.id}/status`));
    const result = await response.json();
    assert.deepEqual(Object.keys(result), ["revision"]);
    assert.equal(result.revision, initial.stateRevision);
    assert.deepEqual(await state(project), initial);
  }
  assert.deepEqual(await stamps(), before);
  const source = path.join(project.directory, "scenes/opening.html");
  await atomic(source, (await readFile(source,"utf8")).replace('Read-only snapshot</h1>', 'Observed update</h1>'));
  assert.equal((await state(project)).stateRevision, initial.stateRevision);
  await refresh(project);
  const changed = await state(project);
  assert.notEqual(changed.stateRevision, initial.stateRevision);
  assert(changed.preview.elements.some((item)=>item.text==='Observed update'));
  await Promise.all([publishState(project, true), message(project, { role: "comment", text: "Concurrent comment" })]);
  assert((await state(project)).messages.some((entry) => entry.text === "Concurrent comment"));
  console.log("PASS immutable state reads, tiny revision polling, explicit source observation and concurrent comment publication");
} finally { await rm(project.directory,{recursive:true,force:true}); await atomic(path.join(registry,'projects.json'),(await listProjects()).filter((item)=>item.id!==project.id)); }
