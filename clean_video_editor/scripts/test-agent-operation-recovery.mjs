import assert from "node:assert/strict";
import { readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { applyCommand } from "../lib/editor/commands.mjs";
import { OperationError, inspectOperations } from "../lib/editor/operations.mjs";
import { undoChatTurn } from "../lib/editor/chat-history.mjs";
import { atomic, listProjects, meta, registry, runState } from "../lib/editor/storage.mjs";
import { cancelRun } from "../lib/editor/runs.mjs";
const project = await createProject("Recovery fixture");
try {
  const inspected = await inspectOperations(project);
  const target = inspected.targets.find((item) => item.name === "Main title");
  const request = 'Change only the opening headline to "Deterministic recovery works". Use inspect_project and replace_text. Preserve all timing and other content.';
  const result = await applyCommand(project, { type: "text.replace", revision: inspected.revision, targetId: target.id, expectedText: target.expectedText, text: "Deterministic recovery works", request }, {
    perform: async (prepared, attempt) => { await prepared.apply(); throw new OperationError("TEST_TRANSIENT", `Recovery integration failure ${attempt}`, { attempt }); },
  });
  assert.equal(result.recovering, true);
  assert.equal(result.attempts.length, 3);
  const limit = Date.now() + 600000;
  let run;
  while (Date.now() < limit) {
    run = await runState(project);
    if (!["starting", "working"].includes(run.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.equal(run.status, "completed", JSON.stringify({ status: run.status, error: run.error, project: project.directory }));
  const current = await state(project);
  assert(current.preview.elements.some((element) => element.text === "Deterministic recovery works"));
  const users = current.messages.filter((entry) => entry.role === "user");
  assert.equal(users.length, 1);
  assert.equal(users[0].text, request);
  assert.equal(run.operationRecovery.request, request);
  assert.equal(run.operationRecovery.attempts.length, 3);
  assert(current.messages.some((entry) => entry.activity?.label === "replace_text"));
  const logs = await Promise.all((await readdir(meta(project, "operations"))).map(async (file) => JSON.parse(await readFile(meta(project, "operations/" + file), "utf8"))));
  assert(logs.some((log) => log.status === "completed" && log.operation.type === "text.replace"));
  assert(logs.some((log) => log.status === "failed" && log.attempts.length === 3));
  await undoChatTurn(project, users[0].id);
  assert((await readFile(path.join(project.directory, "index.html"), "utf8")).includes("Recovery fixture</h1>"));
  console.log("PASS three failed attempts → real Clippy recovery with original request/logs → deterministic MCP edit → same-turn undo");
} finally {
  const run = await runState(project);
  if (["starting", "working"].includes(run?.status)) {
    await cancelRun(project);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
