import { allMessages, messages, checkpoints, restoreSource, json, atomic, meta } from "./storage.mjs";
import { beginChange, captureChange, completeChange, abortChange } from "./changes.mjs";

const empty = () => ({ hiddenIds: [], redo: [] });
const chatRole = (entry) => ["user", "assistant", "activity"].includes(entry.role);
const fail = (text) => Object.assign(new Error(text), { status: 409 });

function editedTurns(entries, versions) {
  const seen = new Set();
  return entries.filter((entry) => {
    if (entry.role !== "user" || !entry.runId || seen.has(entry.runId)) return false;
    seen.add(entry.runId);
    const saved = versions.filter((version) => version.runId === entry.runId);
    return saved.length > 1 && (saved[0].signature !== saved.at(-1).signature || JSON.stringify(saved[0].projectState) !== JSON.stringify(saved.at(-1).projectState));
  });
}

export async function chatHistory(project) {
  const history = await json(meta(project, "chat-history.json"), empty());
  const current = await json(meta(project, "current.json"));
  const redo = history.redo.at(-1);
  return {
    undoableTurns: editedTurns(await messages(project), await checkpoints(project, { provisional: true })).map((entry) => entry.id),
    redo: redo?.restoredCheckpointId === current?.id ? { request: redo.request } : null,
  };
}

async function restoreChat(project, kind, turnId) {
  const run = await beginChange(project, { kind }, { protect: false });
  let backup, history;
  try {
    history = await json(meta(project, "chat-history.json"), empty());
    const current = await json(meta(project, "current.json"));
    const entries = await messages(project);
    const versions = await checkpoints(project, { provisional: true });
    const pending = history.redo.at(-1);
    let target, request, next;
    if (kind === "undo") {
      request = editedTurns(entries, versions).find((entry) => entry.id === turnId);
      if (!request) throw fail("This turn has no changes to undo.");
      target = versions.filter((version) => version.runId === request.runId).at(-1).id;
      const raw = await allMessages(project);
      const removed = raw.slice(raw.findIndex((entry) => entry.id === request.id)).filter(chatRole).map((entry) => entry.id);
      next = { hiddenIds: [...new Set([...history.hiddenIds, ...removed])], redo: pending?.restoredCheckpointId === current?.id ? [...history.redo] : [] };
    } else {
      if (!pending || pending.restoredCheckpointId !== current?.id) throw fail("There is no turn to redo after these changes.");
      target = pending.checkpointId;
      request = pending.request;
      next = { hiddenIds: pending.hiddenIds, redo: history.redo.slice(0, -1) };
    }
    backup = await captureChange(project, run);
    await restoreSource(project, target);
    await completeChange(project, run, { afterCheckpoint: async (saved) => {
      if (kind === "undo") next.redo.push({ request, checkpointId: backup, hiddenIds: history.hiddenIds, restoredCheckpointId: saved.id });
      else if (next.redo.length) next.redo.at(-1).restoredCheckpointId = saved.id;
      await atomic(meta(project, "chat-history.json"), next);
    } });
    return { request };
  } catch (error) {
    if (history) await atomic(meta(project, "chat-history.json"), history);
    await abortChange(project, run, error);
    throw error;
  }
}

export const undoChatTurn = (project, id) => restoreChat(project, "undo", id);
export const redoChatTurn = (project) => restoreChat(project, "redo");
