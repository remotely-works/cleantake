import { acquire, release, checkpoint, restoreSource, atomic, json, meta, message, uid, now } from "./storage.mjs";
import { refresh } from "./preview.mjs";
import { projectBrief, validateChoices } from "./brief.mjs";

export async function beginChange(project, input = {}, { acquired = false, record = false, protect = true } = {}) {
  const run = { id: uid(), kind: "edit", status: "working", at: now(), pid: process.pid, ...input };
  if (!acquired) await acquire(project, run);
  try {
    run.brief = protect ? await projectBrief(project) : null;
    if (record) {
      run.record = true;
      await message(project, { role: "user", runId: run.id, mode: "edit", text: run.text, selection: run.selection, references: run.references || [] });
    }
    await atomic(meta(project, "run.json"), run);
    return run;
  } catch (error) {
    await release(project, { ...run, status: "failed", error: error.message });
    throw error;
  }
}

export async function captureChange(project, run) {
  if (!run.checkpointId) {
    run.checkpointId = (await checkpoint(project, "Before: " + (run.text || run.kind).slice(0, 90), run.id, { provisional: true })).id;
    await atomic(meta(project, "run.json"), run);
  }
  return run.checkpointId;
}

export async function completeChange(project, run, { commit = Boolean(run.checkpointId), text, afterCheckpoint } = {}) {
  let saved = null;
  if (commit) {
    const preview = await refresh(project);
    if (preview.error) throw new Error(preview.error);
    if (run.brief) {
      const conflicts = await validateChoices(project, run.brief);
      if (conflicts.length) throw Object.assign(new Error(conflicts.map((item) => item.reason).join(" ")), { conflicts });
    }
    const baseline = await json(meta(project, `checkpoints/${run.checkpointId}/checkpoint.json`));
    const previous = await json(meta(project, "current.json"));
    const unrecorded = baseline?.signature !== previous?.signature || JSON.stringify(baseline?.projectState) !== JSON.stringify(previous?.projectState);
    if (baseline?.provisional && unrecorded) { delete baseline.provisional; await atomic(meta(project, `checkpoints/${run.checkpointId}/checkpoint.json`), baseline); }
    saved = await checkpoint(project, run.text || run.kind, run.id);
    run.completedCheckpoint = saved.id;
  }
  if (afterCheckpoint) await afterCheckpoint(saved);
  if (run.record) await message(project, { role: "assistant", runId: run.id, text: text || "Applied " + (run.text || run.kind) + "." });
  await release(project, { ...run, status: run.status === "awaiting_input" ? run.status : "completed", endedAt: now() });
  return saved;
}

export async function abortChange(project, run, error, status = "failed") {
  try {
    if (run.checkpointId) {
      await restoreSource(project, run.checkpointId);
      await refresh(project);
    }
  } finally {
    await release(project, { ...run, status, error: error.message, endedAt: now() });
  }
}

export async function applyChange(project, input, apply, options) {
  const run = await beginChange(project, input, { record: true, ...options });
  try {
    await captureChange(project, run);
    const result = await apply(run);
    const saved = await completeChange(project, run);
    return result === undefined ? saved : result;
  } catch (error) {
    await abortChange(project, run, error);
    throw error;
  }
}
