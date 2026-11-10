import assert from "node:assert/strict";
import { readFile, rm, cp } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { applyCommand as runCommand } from "../lib/editor/commands.mjs";
import { applyChange } from "../lib/editor/changes.mjs";
import { OperationError, inspectOperations } from "../lib/editor/operations.mjs";
import { cancelRun } from "../lib/editor/runs.mjs";
import { saveBrief, projectBrief } from "../lib/editor/brief.mjs";
import { undoChatTurn, redoChatTurn } from "../lib/editor/chat-history.mjs";
import { atomic, busy, listProjects, meta, registry, uid } from "../lib/editor/storage.mjs";
const applyCommand = (project, input, options = {}) => runCommand(project, input, { recover: false, ...options });
const project = await createProject("Deterministic fixture");
const source = path.join(project.directory, "index.html");
try {
  await applyChange(project, { text: "Add operation fixtures" }, async () => {
    await cp(new URL("../public/demo/transcription-test.wav", import.meta.url), path.join(project.directory, "assets/voice.wav"));
    await atomic(source, (await readFile(source, "utf8")).replace('</main>', '<audio id="voice" class="clip" src="assets/voice.wav" data-start="0" data-duration="4" data-track-index="4" data-volume="1"></audio><section id="captions" data-composition-id="captions" data-track-kind="captions" data-start="0" data-duration="16"><p id="cue-one" class="clip" data-start="0" data-duration="8" data-track-index="3">First <strong>words</strong></p><p id="cue-two" class="clip" data-start="8" data-duration="8" data-track-index="3">Second words</p></section></main>'));
  });
  let snapshot = await inspectOperations(project);
  const title = snapshot.targets.find((item) => item.name === "Main title");
  assert(title.canReplaceText);
  const command = { type: "text.replace", revision: snapshot.revision, targetId: title.id, expectedText: title.expectedText, text: 'Exact <new> & "safe" title', operationId: uid() };
  const replaced = await applyCommand(project, command);
  assert.equal(replaced.attempts.length, 1);
  assert((await readFile(source, "utf8")).includes('Exact &lt;new&gt; &amp; &quot;safe&quot; title'));
  const count = (await state(project)).checkpoints.length;
  assert.equal((await applyCommand(project, command)).cached, true);
  assert.equal((await state(project)).checkpoints.length, count);
  const turn = (await state(project)).messages.findLast((entry) => entry.role === "user");
  await undoChatTurn(project, turn.id);
  assert((await readFile(source, "utf8")).includes("Deterministic fixture</h1>"));
  await redoChatTurn(project);
  for (const style of ["clean", "boxed", "bold"]) {
    snapshot = await inspectOperations(project);
    const result = await applyCommand(project, { type: "subtitles.style", style, revision: snapshot.revision, targetIds: [snapshot.subtitles[0].id] });
    assert.equal(result.attempts.length, 1);
    assert((await readFile(source, "utf8")).includes('First <strong>words</strong>'));
  }
  snapshot = await inspectOperations(project);
  const audio = snapshot.targets.find((item) => item.tag === "audio");
  await applyCommand(project, { type: "audio.set", revision: snapshot.revision, targetId: audio.id, volume: .4, fadeIn: .2, fadeOut: .3 });
  assert.deepEqual((await inspectOperations(project)).targets.find((item) => item.id === audio.id).audio, { volume: .4, fadeIn: .2, fadeOut: .3, automated: false });
  snapshot = await inspectOperations(project);
  const before = await readFile(source, "utf8");
  let tries = 0;
  const retried = await applyCommand(project, { type: "audio.set", revision: snapshot.revision, targetId: audio.id, volume: .5 }, { perform: async (prepared) => { await prepared.apply(); if (++tries < 3) throw new OperationError("TEST_TRANSIENT", "Temporary test failure"); } });
  assert.equal(retried.attempts.length, 3);
  assert.equal(retried.attempts.filter((attempt) => attempt.rolledBack).length, 2);
  snapshot = await inspectOperations(project);
  const restore = await readFile(source, "utf8");
  const originalRequest = "Please make this narration quieter without changing the words.";
  let recovery;
  const failed = await applyCommand(project, { type: "audio.set", revision: snapshot.revision, targetId: audio.id, volume: .2, request: originalRequest }, { recover: true, perform: async (prepared) => { await prepared.apply(); throw new OperationError("TEST_FAILURE", "Detailed injected failure", { fact: "kept" }); }, escalate: async (value) => { recovery = value; assert.equal(await busy(project), false); return { id: "recovery-test" }; } });
  assert.equal(failed.recovering, true);
  assert.equal(recovery.request, originalRequest);
  assert.equal(recovery.attempts.length, 3);
  assert(recovery.attempts.every((item) => item.rolledBack && item.error.details.fact === "kept" && item.error.stack));
  assert.equal(await readFile(source, "utf8"), restore);
  assert.equal(JSON.parse(await readFile(recovery.logFile, "utf8")).request, originalRequest);
  assert.equal(await busy(project), false);
  await assert.rejects(applyCommand(project, { type: "text.replace", targetId: title.id, expectedText: "stale text", text: "Wrong" }, { escalate: () => { throw new Error("Must not escalate stale text"); } }), (error) => error.code === "STALE_REVISION" && error.details.attempts.length === 1);
  const brief = await projectBrief(project);
  await saveBrief(project, { action: "choice", revision: brief.revision, choice: { text: "Keep the title", property: "text", scope: { kind: "layer", id: title.id } } });
  snapshot = await inspectOperations(project);
  const lockedText = snapshot.targets.find((item) => item.id === title.id).expectedText;
  await assert.rejects(applyCommand(project, { type: "text.replace", targetId: title.id, expectedText: lockedText, text: "Forbidden" }), (error) => error.code === "PROTECTED_CHOICE" && error.details.attempts.length === 1);
  assert.equal((await inspectOperations(project)).targets.find((item) => item.id === title.id).expectedText, lockedText);
  const beforeCancel = await readFile(source, "utf8");
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: audio.id, volume: .1 }, { perform: async (prepared) => { await prepared.apply(); await cancelRun(project); } }), (error) => error.code === "CANCELLED" && error.details.attempts.length === 1);
  assert.equal(await readFile(source, "utf8"), beforeCancel);
  assert.equal(await busy(project), false);
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: audio.id, fadeIn: 4, fadeOut: 1 }), (error) => error.code === "INVALID_ARGUMENT" && error.details.attempts.length === 1);
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: "missing", volume: .2 }), (error) => error.code === "TARGET_MISSING" && error.details.attempts.length === 1);
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: audio.id, revision: "outdated", volume: .2 }), (error) => error.code === "STALE_REVISION" && error.details.attempts.length === 1);
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: audio.id, volume: .2 }, { perform: async () => {} }), (error) => error.code === "POSTCONDITION_FAILED" && error.details.attempts.length === 3);
  assert.equal(await readFile(source, "utf8"), beforeCancel);
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: audio.id, volume: .2 }, { perform: async (prepared) => {
    await prepared.apply();
    await atomic(source, (await readFile(source, "utf8")).replace('data-duration="16"', 'data-duration="17"'));
  } }), (error) => error.code === "POSTCONDITION_FAILED" && error.details.attempts.length === 3);
  assert.equal(await readFile(source, "utf8"), beforeCancel);
  await applyChange(project, { text: "Add automated audio fixture" }, async () => {
    await atomic(source, beforeCancel.replace('id="voice"', 'id="voice" data-automation=\'{"version":1,"lanes":[{"target":"volume","points":[{"t":0,"v":1},{"t":4,"v":0}]}]}\''));
  });
  await assert.rejects(applyCommand(project, { type: "audio.set", targetId: audio.id, volume: .2 }), (error) => error.code === "UNSUPPORTED_STRUCTURE" && error.details.attempts.length === 3);
  await applyChange(project, { text: "Add animated captions fixture" }, async () => {
    await atomic(source, beforeCancel.replace('window.__timelines.film=tl;', "tl.to('#cue-one',{backgroundColor:'#fff',duration:1},0);window.__timelines.film=tl;"));
  });
  await assert.rejects(applyCommand(project, { type: "subtitles.style", style: "clean" }), (error) => error.code === "UNSUPPORTED_STRUCTURE" && error.details.attempts.length === 3);
  await applyChange(project, { text: "Add script-driven text fixture" }, async () => {
    await atomic(source, beforeCancel.replace('window.__timelines.film=tl;', "document.querySelector('#main-title').textContent='Dynamic title';window.__timelines.film=tl;"));
  });
  assert.equal((await inspectOperations(project)).targets.find((item) => item.id === title.id).canReplaceText, false);
  await assert.rejects(applyCommand(project, { type: "text.replace", targetId: title.id, expectedText: lockedText, text: "Static title" }), (error) => error.code === "UNSUPPORTED_STRUCTURE");
  assert.notEqual(before, restore);
  console.log("PASS exact edits, presets, gain/fades, idempotency, undo/redo, retries, rollback, recovery logs, cancellation, missing/stale/protected targets, invalid fades, postconditions and animation conflicts");
} finally {
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
