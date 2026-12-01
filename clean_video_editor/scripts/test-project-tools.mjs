import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { createProject, state } from "../lib/editor/api.mjs";
import { beginChange, captureChange, completeChange, abortChange } from "../lib/editor/changes.mjs";
import { atomic, listProjects, meta, registry } from "../lib/editor/storage.mjs";
const project = await createProject("Tools fixture");
let child, run;
try {
  run = await beginChange(project, { mode: "edit", text: "Change the title" });
  await captureChange(project, run);
  child = spawn(process.execPath, [new URL("./project-tools.mjs", import.meta.url).pathname, "--project", project.id, "--run", run.id], { stdio: ["pipe", "pipe", "pipe"] });
  const pending = new Map();
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => { const value = JSON.parse(line); pending.get(value.id)?.(value); pending.delete(value.id); });
  let id = 0;
  const call = (method, params) => new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => reject(new Error("Project tool timed out")), 20000);
    pending.set(requestId, (value) => { clearTimeout(timer); resolve(value); });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
  });
  assert.equal((await call("initialize", { protocolVersion: "2024-11-05" })).result.serverInfo.name, "clean-video-project");
  assert.equal((await call("tools/list", {})).result.tools.length, 7);
  const inspected = (await call("tools/call", { name: "inspect_project", arguments: {} })).result.structuredContent;
  const target = inspected.targets.find((item) => item.name === "Main title");
  const changed = (await call("tools/call", { name: "replace_text", arguments: { revision: inspected.revision, targetId: target.id, expectedText: target.expectedText, text: "Changed through a tool" } })).result;
  assert.equal(changed.isError, undefined);
  assert.equal(changed.structuredContent.attempts.length, 1);
  assert((await readFile(path.join(project.directory, "scenes/opening.html"), "utf8")).includes("Changed through a tool"));
  await atomic(meta(project, "run.json"), { ...run, mode: "ask" });
  const denied = (await call("tools/call", { name: "replace_text", arguments: { targetId: target.id, expectedText: "Changed through a tool", text: "Must not happen" } })).result;
  assert.equal(denied.isError, true);
  assert.equal(denied.structuredContent.code, "READ_ONLY");
  await atomic(meta(project, "run.json"), run);
  await completeChange(project, run);
  assert.equal((await state(project)).busy, false);
  const expired = await call("tools/call", { name: "inspect_project", arguments: {} });
  assert.match(expired.error.message, /no longer active/);
  console.log("PASS project MCP discovery, real source operation, held transaction, Ask-mode denial and expired-turn isolation");
} catch (error) {
  if (run) await abortChange(project, run, error);
  throw error;
} finally {
  child?.kill("SIGTERM");
  await rm(project.directory, { recursive: true, force: true });
  await atomic(path.join(registry, "projects.json"), (await listProjects()).filter((item) => item.id !== project.id));
}
