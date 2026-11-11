import { beginChange, applyChange } from "./changes.mjs";
import { agentCommand, commandName } from "./slash-commands.mjs";
import { projectWorkflows } from "./workflows.mjs";
import { resolveReferences, resolveViewContext } from "./references.mjs";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  root,
  registry,
  meta,
  now,
  uid,
  atomic,
  message,
  release,
  runState,
  alive,
  restoreSource,
  json,
  busy,
  registerProject,
} from "./storage.mjs";
import { refresh } from "./preview.mjs";


export async function startRun(project, input, continuation = {}) {
  if (!String(input.text || "").trim())
    throw new Error("Write a request first");
  if (input.mode !== undefined && !["ask", "edit"].includes(input.mode)) throw new Error("Invalid chat mode");
  const name = commandName(input.text);
  const workflow = (await projectWorkflows(project)).items.find((item) => item.name === name);
  if (name && !agentCommand(input.text) && !workflow) throw new Error("Unknown workflow. Use /workflows to create one.");
  const feedbackId = input.feedbackId || input.replyTo || null;
  const inputReferences = [...(input.references || [])];
  if (feedbackId && !inputReferences.some((reference) => reference.kind === "annotation" && reference.id === feedbackId))
    inputReferences.push({ kind: "annotation", id: feedbackId, token: `@comment-${feedbackId}` });
  const references = await resolveReferences(project, inputReferences);
  const feedback = references.find((reference) => reference.kind === "annotation" && reference.id === feedbackId);
  const selection = input.selection || feedback?.selection;
  const run = {
    agent: "clippy",
    mode: input.mode || "edit",
    workflow: workflow || null,
    id: continuation.id || uid(),
    status: "starting",
    operationRecovery: input.operationRecovery || null,
    kind: input.kind || "edit",
    text: String(input.text).slice(0, 16000),
    command: agentCommand(input.text),
    selection: selection
      ? {
          ...selection,
          strokes: input.strokes || [],
          drawing: input.drawing || null,
          recording: input.recording || null,
        }
      : null,
    references,
    viewContext: await resolveViewContext(project, input.viewContext),
    feedbackId,
    at: now(),
    pid: null,
  };
  const change = await beginChange(project, run);
  Object.assign(run, change);
  try {
  await atomic(meta(project, "run.json"), run);
  if (!continuation.requestRecorded) await message(project, {
    role: "user",
    text: run.text,
    command: run.command,
    mode: run.mode,
    selection: run.selection,
    references: run.references,
    viewContext: run.viewContext,
    feedbackId: run.feedbackId,
    runId: run.id,
  });
    const temporary = path.join(registry, "tmp");
    await mkdir(temporary, { recursive: true });
    const log = await import("node:fs");
    const out = log.openSync(meta(project, "worker.log"), "a");
    const child = spawn(
      process.execPath,
      [path.join(root, "clean_video_editor/scripts/editor-worker.mjs"), project.id],
      {
        cwd: root,
        detached: true,
        stdio: ["ignore", out, out],
        env: {
          ...process.env,
          DO_NOT_TRACK: "1",
          NEXT_TELEMETRY_DISABLED: "1",
          TMPDIR: temporary,
          TMP: temporary,
          TEMP: temporary,
        },
      },
    );
    log.closeSync(out);
    child.unref();
    run.pid = child.pid;
    return run;
  } catch (e) {
    await release(project, { ...run, status: "failed", error: e.message });
    throw e;
  }
}
export async function recover(project) {
  const run = await runState(project);
  if (
    run &&
    ["starting", "working", "cancelling"].includes(run.status) &&
    Date.now() - Date.parse(run.at) > 10000 &&
    !alive(run.pid)
  ) {
    if (run.checkpointId) await restoreSource(project, run.checkpointId);
    await message(project, {
      role: "assistant",
      text: run.checkpointId ? "The editing process stopped. The starting checkpoint was restored; you can retry." : "The editing process stopped before applying an edit; you can retry.",
      runId: run.id,
    });
    await release(project, { ...run, status: "interrupted", endedAt: now() });
  }
  return await runState(project);
}
const observing = new Map();
/** Recover an orphaned run and record source edits made outside the editor; called while a client watches the project. */
export function observe(project) {
  if (!observing.has(project.id)) observing.set(project.id, (async () => {
    await recover(project);
    const preview = await refresh(project);
    const current = await json(meta(project, "current.json"));
    if (!preview.error && !await busy(project) && current?.signature !== preview.sourceHash) await registerProject(project.directory, project.name);
  })().finally(() => observing.delete(project.id)));
  return observing.get(project.id);
}
export async function cancelRun(project) {
  const run = await runState(project);
  if (!run || !["starting", "working"].includes(run.status))
    throw new Error("No active run");
  await atomic(meta(project, "cancel"), run.id);
  if (run.kind !== "command" && run.pid && alive(run.pid)) process.kill(run.pid, "SIGTERM");
  return { ...run, status: "cancelling" };
}
export async function steer(project, text, references = [], viewContext = null) {
  const run = await runState(project);
  if (!["starting", "working"].includes(run?.status))
    throw new Error("No active run");
  const entry = await message(project, {
    role: "user",
    text: String(text).slice(0, 16000),
    runId: run.id,
    steering: true,
    command: agentCommand(text),
    references: await resolveReferences(project, references),
    viewContext: await resolveViewContext(project, viewContext),
  });
  return entry;
}
export async function restore(project, id) {
  return applyChange(project, { kind: "restore", text: "Restore selected version" }, async () => {
    await restoreSource(project, id);
  }, { protect: false });
}
