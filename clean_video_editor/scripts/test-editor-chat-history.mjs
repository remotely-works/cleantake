import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { acquire, release, checkpoint, message, messages, allMessages, atomic, registry, listProjects, uid } from "../lib/editor/storage.mjs";
import { undoChatTurn, redoChatTurn } from "../lib/editor/chat-history.mjs";

const project = await createProject("Chat history test");
const source = path.join(project.directory, "scenes/opening.html");
const original = await readFile(source, "utf8");
async function turn(text, title) {
  const run = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, run);
  try {
    const request = await message(project, { role: "user", text, runId: run.id, mode: "edit", selection: { name: "Main title", time: 2 }, references: [{ kind: "scene", id: "opening", token: "@Opening", label: "Opening" }] });
    await checkpoint(project, "Before request", run.id);
    await atomic(source, original.replace("Chat history test</h1>", title + "</h1>"));
    await checkpoint(project, text, run.id);
    await message(project, { role: "assistant", text: `Changed to ${title}`, runId: run.id });
    return request;
  } finally { await release(project, { ...run, status: "completed" }); }
}
try {
  const first = await turn("@Opening Use the first title", "First title");
  const second = await turn("@Opening Use the second title", "Second title");
  const comment = await message(project, { role: "comment", text: "Keep this feedback" });
  assert.deepEqual((await state(project)).chatHistory.undoableTurns, [first.id, second.id]);
  const result = await undoChatTurn(project, first.id);
  assert.equal(result.request.text, first.text);
  assert.deepEqual(result.request.references, first.references);
  assert.equal(await readFile(source, "utf8"), original);
  assert.deepEqual((await messages(project)).map((entry) => entry.id), [comment.id]);
  assert((await allMessages(project)).some((entry) => entry.id === second.id));
  assert.equal((await state(project)).chatHistory.redo.request.id, first.id);
  await redoChatTurn(project);
  assert((await readFile(source, "utf8")).includes("Second title</h1>"));
  assert((await messages(project)).some((entry) => entry.id === second.id));
  await undoChatTurn(project, second.id);
  assert((await readFile(source, "utf8")).includes("First title</h1>"));
  await undoChatTurn(project, first.id);
  assert.equal(await readFile(source, "utf8"), original);
  await redoChatTurn(project);
  assert((await readFile(source, "utf8")).includes("First title</h1>"));
  assert(!(await messages(project)).some((entry) => entry.id === second.id));
  await redoChatTurn(project);
  assert((await readFile(source, "utf8")).includes("Second title</h1>"));
  const lock = { id: uid(), status: "working", pid: process.pid };
  await acquire(project, lock);
  await assert.rejects(undoChatTurn(project, first.id), (error) => error.status === 423);
  await release(project, { ...lock, status: "completed" });
  await undoChatTurn(project, first.id);
  const branched = await turn("Use a different direction", "Branched title");
  assert.equal((await state(project)).chatHistory.redo, null);
  await assert.rejects(redoChatTurn(project), /no turn to redo/);
  assert((await readFile(source, "utf8")).includes("Branched title</h1>"));
  const active = await messages(project);
  assert(active.some((entry) => entry.id === branched.id));
  assert(!active.some((entry) => entry.id === first.id || entry.id === second.id));
  assert(active.some((entry) => entry.id === comment.id));
  assert((await state(project)).checkpoints.length > 10);
  assert.equal((await state(project)).busy, false);
  console.log("PASS turn rollback, later-chat removal, retained versions, exact redo, nested undo/redo, new branches, restored request context and writer locks");
} finally {
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
