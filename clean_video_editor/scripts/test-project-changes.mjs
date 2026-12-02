import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { applyCommand } from "../lib/editor/commands.mjs";
import { applyChange } from "../lib/editor/changes.mjs";
import { saveBrief, projectBrief } from "../lib/editor/brief.mjs";
import { undoChatTurn, redoChatTurn } from "../lib/editor/chat-history.mjs";
import { atomic, registry, listProjects, busy } from "../lib/editor/storage.mjs";
const project = await createProject("Shared change path");
try {
  const planFile = path.join(project.directory, "edit/shot-plan.json");
  await applyChange(project, { text: "Add captions" }, async () => {
    await atomic(path.join(project.directory, "edit/speech.json"), JSON.stringify({ tracks: [] }, null, 2) + "\n");
    await atomic(path.join(project.directory, "edit/speech-cues.json"), JSON.stringify({ captions: true, cutaways: [] }, null, 2) + "\n");
  });
  await applyCommand(project, { type: "subtitles.visibility", enabled: false });
  let current = await state(project);
  assert.equal(current.preview.subtitles[0].enabled, false);
  const hide = current.messages.findLast((entry) => entry.role === "user");
  assert(current.chatHistory.undoableTurns.includes(hide.id));
  await undoChatTurn(project, hide.id);
  assert.equal((await state(project)).preview.subtitles[0].enabled, true);
  await redoChatTurn(project);
  assert.equal((await state(project)).preview.subtitles[0].enabled, false);
  await saveBrief(project, { action: "brief", revision: (await projectBrief(project)).revision, text: "Keep it clear" });
  current = await state(project);
  const briefTurn = current.messages.findLast((entry) => entry.role === "user");
  assert(current.chatHistory.undoableTurns.includes(briefTurn.id));
  await undoChatTurn(project, briefTurn.id);
  assert.equal((await projectBrief(project)).text, "");
  await redoChatTurn(project);
  assert.equal((await projectBrief(project)).text, "Keep it clear");
  const before = await readFile(planFile, "utf8");
  await assert.rejects(applyChange(project, { text: "Invalid edit" }, async () => { await atomic(planFile, "{ broken"); }), /JSON|plan|Unexpected/i);
  assert.equal(await readFile(planFile, "utf8"), before);
  assert.equal(await busy(project), false);
  console.log("PASS shared transaction: deterministic captions, chat undo/redo, metadata rollback and invalid-source recovery");
} finally {
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
