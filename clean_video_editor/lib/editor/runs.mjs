import { projectWorkflows } from "./workflows.mjs";
import { projectBrief } from "./brief.mjs";
import { resolveReferences, resolveViewContext } from "./references.mjs";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  root,
  meta,
  now,
  uid,
  atomic,
  message,
  acquire,
  release,
  runState,
  alive,
  requireIdle,
  restoreSource,
  checkpoint,
} from "./storage.mjs";

const commandText = (text) => String(text).trimStart().replace(/^@clippy\b\s*/i, "");
export const requestCommand = (text) => commandText(text).match(/^\/(trim|subtitles|brief|brand)(?:\s|$)/i)?.[1]?.toLowerCase() || null;

export async function startRun(project, input) {
  if (!String(input.text || "").trim())
    throw new Error("Write a request first");
  if (input.mode !== undefined && !["ask", "edit"].includes(input.mode)) throw new Error("Invalid chat mode");
  const name = commandText(input.text).match(/^\/([a-z][a-z0-9-]*)\b/i)?.[1]?.toLowerCase();
  const workflow = (await projectWorkflows(project)).items.find((item) => item.name === name);
  if (name && !["trim", "subtitles", "brief", "brand"].includes(name) && !workflow) throw new Error("Unknown workflow. Use /workflows to create one.");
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
    id: uid(),
    status: "starting",
    kind: input.kind || "edit",
    text: String(input.text).slice(0, 16000),
    command: requestCommand(input.text),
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
  await acquire(project, run);
  try {
  run.brief = await projectBrief(project);
  await atomic(meta(project, "run.json"), run);
  await message(project, {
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
    const temporary = path.join(root, ".flask-editor/tmp");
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
    await atomic(meta(project, "run.json"), {
      ...(await runState(project)),
      pid: child.pid,
    });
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
export async function cancelRun(project) {
  const run = await runState(project);
  if (!run || !["starting", "working"].includes(run.status))
    throw new Error("No active run");
  await atomic(meta(project, "cancel"), run.id);
  if (run.pid && alive(run.pid)) process.kill(run.pid, "SIGTERM");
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
    command: requestCommand(text),
    references: await resolveReferences(project, references),
    viewContext: await resolveViewContext(project, viewContext),
  });
  return entry;
}
export async function restore(project, id) {
  await requireIdle(project);
  const run = {
    id: uid(),
    status: "working",
    kind: "restore",
    at: now(),
    pid: process.pid,
  };
  await acquire(project, run);
  try {
    await restoreSource(project, id);
    const saved = await checkpoint(project, "Restored earlier version", run.id);
    await message(project, {
      role: "assistant",
      text: "Restored the selected version. All later checkpoints remain in history.",
      runId: run.id,
    });
    await release(project, { ...run, status: "completed", endedAt: now() });
    return saved;
  } catch (e) {
    await release(project, { ...run, status: "failed", error: e.message });
    throw e;
  }
}
