import { acquire, release, allMessages, messages, checkpoints, checkpoint, restoreSource, json, atomic, meta, uid, now } from "./storage.mjs";
import { refresh } from "./preview.mjs";

const empty = () => ({ hiddenIds: [], redo: [] });
const chatRole = (entry) => ["user", "assistant", "activity"].includes(entry.role);
const fail = (text) => Object.assign(new Error(text), { status: 409 });

function editedTurns(entries, versions) {
  const seen = new Set();
  return entries.filter((entry) => {
    if (entry.role !== "user" || !entry.runId || seen.has(entry.runId)) return false;
    seen.add(entry.runId);
    const saved = versions.filter((version) => version.runId === entry.runId);
    return saved.length > 1 && saved[0].signature !== saved.at(-1).signature;
  });
}

export async function chatHistory(project) {
  const history = await json(meta(project, "chat-history.json"), empty());
  const current = await json(meta(project, "current.json"));
  const redo = history.redo.at(-1);
  return {
    undoableTurns: editedTurns(await messages(project), await checkpoints(project)).map((entry) => entry.id),
    redo: redo?.restoredCheckpointId === current?.id ? { request: redo.request } : null,
  };
}

async function restoreChat(project, kind, turnId) {
  const run = { id: uid(), kind, status: "working", at: now(), pid: process.pid };
  await acquire(project, run);
  let backup, history, errorMessage;
  let status = "failed";
  try {
    history = await json(meta(project, "chat-history.json"), empty());
    const current = await json(meta(project, "current.json"));
    const entries = await messages(project);
    const versions = await checkpoints(project);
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
    backup = await checkpoint(project, `Before ${kind}`, run.id);
    await restoreSource(project, target);
    const preview = await refresh(project);
    if (preview.error) throw new Error(preview.error);
    const saved = await checkpoint(project, kind === "undo" ? "Undid chat turn" : "Redid chat turn", run.id);
    if (kind === "undo") next.redo.push({ request, checkpointId: backup.id, hiddenIds: history.hiddenIds, restoredCheckpointId: saved.id });
    else if (next.redo.length) next.redo.at(-1).restoredCheckpointId = saved.id;
    await atomic(meta(project, "chat-history.json"), next);
    status = "completed";
    return { request };
  } catch (error) {
    errorMessage = error.message;
    if (backup) {
      await restoreSource(project, backup.id);
      await refresh(project);
      await atomic(meta(project, "current.json"), backup);
      await atomic(meta(project, "chat-history.json"), history);
    }
    throw error;
  } finally {
    await release(project, { ...run, status, endedAt: now(), ...(errorMessage ? { error: errorMessage } : {}) });
  }
}

export const undoChatTurn = (project, id) => restoreChat(project, "undo", id);
export const redoChatTurn = (project) => restoreChat(project, "redo");
