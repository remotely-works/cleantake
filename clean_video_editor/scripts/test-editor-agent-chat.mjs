import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { projectWorkflows, saveWorkflows } from "../lib/editor/workflows.mjs";
import { transcriptQuotes } from "../lib/editor/transcripts.mjs";
import { resolveReferences } from "../lib/editor/references.mjs";
import { agentCommand } from "../lib/editor/slash-commands.mjs";
import { compareVersions } from "../lib/editor/comparisons.mjs";
import { acquire, release, checkpoint, atomic, listProjects, registry, uid } from "../lib/editor/storage.mjs";
const project = await createProject("Agent chat source test");
try {
  assert.deepEqual((await projectWorkflows(project)).items, []);
  assert.equal(agentCommand("@clippy /trim @scene:Opening"), "trim");
  const agent = (await resolveReferences(project, [{ kind: "agent", id: "clippy", token: "@clippy" }]))[0];
  assert.equal(agent.agent.name, "Clippy");
  await assert.rejects(resolveReferences(project, [{ kind: "agent", id: "cleantake" }]), /Unknown agent/);
  const workflows = await saveWorkflows(project, { revision: null, items: [{ name: "tighten", instructions: "Keep all facts, shorten repeated pauses." }] });
  await assert.rejects(saveWorkflows(project, { revision: null, items: [] }), /changed/);
  await assert.rejects(saveWorkflows(project, { revision: workflows.revision, items: [{ name: "trim", instructions: "Override" }] }), /unique/);
  const lock = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, lock);
  try {
    const file = path.join(project.directory, "index.html");
    const source = await readFile(file, "utf8");
    await writeFile(file, source.replace('</main>', '<div data-track-kind="captions" data-start="0" data-duration="16" data-track-index="4"><p id="spoken" data-start="2" data-duration="3" data-track-index="5">Find this exact spoken moment</p></div></main>'));
    await checkpoint(project, "Added timed captions");
  } finally { await release(project, { ...lock, status: "completed" }); }
  const current = await state(project);
  assert.equal(current.preview.transcripts.length, 1);
  const quote = current.preview.transcripts[0];
  assert.equal(quote.start, 2);
  assert.equal(quote.end, 5);
  assert.equal(quote.sceneId, "opening");
  const references = await resolveReferences(project, [{ kind: "transcript", id: quote.id, token: "@quote" }]);
  assert.equal(references[0].quote.text, "Find this exact spoken moment");
  await assert.rejects(resolveReferences(project, [{ kind: "transcript", id: "stale" }]), /changed/);
  await writeFile(path.join(project.directory, "unattached.transcript.json"), JSON.stringify({ segments: [{ text: "Unaligned phrase", start: 1, end: 3 }] }));
  const fallback = await transcriptQuotes(project, { elements: [], scenes: [], transcripts: [] });
  assert.equal(fallback[0].start, null);
  assert.equal(fallback[0].sourceStart, 1);
  const ids = current.checkpoints.slice(0, 2).map((version) => version.id);
  const comparison = await compareVersions(project, { ids });
  assert.equal(comparison.comparison.length, 2);
  await assert.rejects(compareVersions(project, { ids: [ids[0], ids[0]] }), /different/);
  console.log("PASS zero/custom workflows, revision checks, reserved commands, timed quote resolution, stale quotes, unaligned transcript and immutable comparison references");
} finally {
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
