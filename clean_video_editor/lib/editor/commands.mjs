import { readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { beginChange, captureChange, completeChange, abortChange } from "./changes.mjs";
import { atomic, checkpoint, json, message, meta, restoreSource, uid, now } from "./storage.mjs";
import { refresh } from "./preview.mjs";
import { validateChoices } from "./brief.mjs";
import { blockedCodes, OperationError, operationText, prepareOperation, validateOperation } from "./operations.mjs";

async function cancelled(project, id) {
  try { return (await readFile(meta(project, "cancel"), "utf8")) === id; }
  catch (error) { if (error.code === "ENOENT") return false; throw error; }
}
function errorRecord(error) {
  const code = error.conflicts ? "PROTECTED_CHOICE" : error.code || (error.status === 423 ? "LOCKED" : error.status === 409 ? "STALE_REVISION" : /different layer type|new layer|valid start|Keep the clip/.test(error.message) ? "INVALID_ARGUMENT" : "EXECUTION_FAILED");
  return { code, message: error.message || String(error), details: error.conflicts || error.details || null, stack: error.stack?.slice(-8000), retryable: !blockedCodes.has(code) && code !== "LOCKED" };
}
export async function applyCommand(project, input, options = {}) {
  validateOperation(input);
  const operationId = input.operationId || uid();
  if (!/^[a-f0-9]{16}$/.test(operationId)) throw new OperationError("INVALID_ARGUMENT", "Invalid operation ID");
  const request = input.request || operationText(input);
  const operation = { ...input };
  delete operation.request;
  delete operation.operationId;
  const fingerprint = createHash("sha256").update(JSON.stringify(operation)).digest("hex");
  const file = meta(project, `operations/${operationId}.json`);
  const previous = await json(file);
  if (previous) {
    if (previous.fingerprint !== fingerprint) throw new OperationError("INVALID_ARGUMENT", "An operation ID cannot be reused for different inputs");
    if (previous.status === "completed") {
      if ((await refresh(project)).revision !== previous.result.revision) throw new OperationError("STALE_REVISION", "This operation already completed, but the project changed afterward");
      return { ...previous.result, operationId, attempts: previous.attempts, cached: true };
    }
    throw new OperationError("INVALID_ARGUMENT", "This operation has already run. Inspect its diagnostics before requesting a new operation", previous);
  }
  const owned = !options.run;
  const run = options.run || await beginChange(project, { kind: "command", text: request, command: input.type.split(".")[0], references: input.references || [], selection: input.selection }, { record: true });
  const log = { operationId, fingerprint, runId: run.id, request, operation, at: now(), status: "working", attempts: [] };
  let baseline;
  try {
    baseline = owned ? await captureChange(project, run) : (await checkpoint(project, "Before deterministic operation", run.id, { provisional: true })).id;
    log.baseline = baseline;
    for (let number = 1; number <= 3; number++) {
      const attempt = { number, at: now() };
      log.attempts.push(attempt);
      await atomic(file, log);
      await message(project, { role: "activity", runId: run.id, activity: { id: operationId, label: request, state: "working", details: `Deterministic attempt ${number}/3` } });
      try {
        if (await cancelled(project, run.id)) throw new OperationError("CANCELLED", "Operation cancelled");
        const prepared = await prepareOperation(project, operation);
        attempt.sourceRevision = prepared.revision;
        attempt.files = prepared.files;
        await (options.perform || ((prepared) => prepared.apply()))(prepared, number);
        if (await cancelled(project, run.id)) throw new OperationError("CANCELLED", "Operation cancelled");
        const result = await prepared.verify();
        if (run.brief) {
          const conflicts = await validateChoices(project, run.brief);
          if (conflicts.length) throw Object.assign(new OperationError("PROTECTED_CHOICE", "The operation conflicts with protected choices"), { conflicts });
        }
        attempt.status = "completed";
        log.result = result;
        break;
      } catch (error) {
        attempt.status = "failed";
        attempt.error = errorRecord(error);
        await restoreSource(project, baseline);
        await refresh(project);
        attempt.rolledBack = true;
        await atomic(file, log);
        if (!attempt.error.retryable) break;
      }
    }
    if (log.result) {
      const saved = owned ? await completeChange(project, run, { text: `Applied ${request}.` }) : null;
      log.status = "completed";
      log.result.checkpointId = saved?.id;
      await atomic(file, log);
      await message(project, { role: "activity", runId: run.id, activity: { id: operationId, label: request, state: "completed", details: JSON.stringify(log.result) } });
      if (owned) await rm(meta(project, "cancel"), { force: true });
      return { ...saved, ...log.result, operationId, attempts: log.attempts };
    }
    log.status = "failed";
    await atomic(file, log);
    const failure = new OperationError(log.attempts.at(-1).error.code, log.attempts.at(-1).error.message, { operationId, attempts: log.attempts, logFile: file });
    await message(project, { role: "activity", runId: run.id, activity: { id: operationId, label: request, state: "failed", details: JSON.stringify(log.attempts) } });
    if (!owned) throw failure;
    await abortChange(project, run, failure);
    await rm(meta(project, "cancel"), { force: true });
    if (log.attempts.length === 3 && log.attempts.every((attempt) => attempt.error.retryable) && options.recover !== false) {
      const recovery = { operationId, request, operation, attempts: log.attempts, logFile: file, baseline, status: "rolled-back" };
      const escalate = options.escalate || (async (recovery) => {
        const { startRun } = await import("./runs.mjs");
        return startRun(project, { text: request, mode: "edit", references: input.references || [], selection: input.selection, operationRecovery: recovery }, { id: run.id, requestRecorded: true });
      });
      const next = await escalate(recovery);
      log.recoveryRunId = next.id;
      await atomic(file, log);
      return { operationId, attempts: log.attempts, recovering: true, runId: next.id };
    }
    throw failure;
  } catch (error) {
    if (owned && log.status === "working") await abortChange(project, run, error);
    throw error;
  }
}
