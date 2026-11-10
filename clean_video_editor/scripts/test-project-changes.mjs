import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { applyCommand } from "../lib/editor/commands.mjs";
import { applyChange } from "../lib/editor/changes.mjs";
import { saveBrief, projectBrief } from "../lib/editor/brief.mjs";
import { undoChatTurn, redoChatTurn } from "../lib/editor/chat-history.mjs";
import { atomic, meta, registry, listProjects, busy } from "../lib/editor/storage.mjs";
const project = await createProject("Shared change path");
try {
  const source = path.join(project.directory, "index.html");
  await applyChange(project, { text: "Add captions" }, async () => {
    const html = await readFile(source, "utf8");
    await atomic(source, html.replace('</main>', '<section id="captions" data-composition-id="captions" data-track-kind="captions" data-start="0" data-duration="16"><p class="clip" data-start="0" data-duration="16" data-track-index="3">Spoken words</p></section></main>'));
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
  const before = await readFile(source, "utf8");
  await assert.rejects(applyChange(project, { text: "Invalid edit" }, async () => { await atomic(source, "broken"); }), /composition|contract|root/i);
  assert.equal(await readFile(source, "utf8"), before);
  assert.equal(await busy(project), false);
  console.log("PASS shared transaction: deterministic captions, chat undo/redo, metadata rollback and invalid-source recovery");
} finally {
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
