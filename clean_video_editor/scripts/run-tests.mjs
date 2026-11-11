import { spawn } from "node:child_process";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { openSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const editor = fileURLToPath(new URL("../", import.meta.url));
const repository = path.dirname(editor.replace(/\/$/, ""));
const flags = process.argv.slice(2).filter((value) => value.startsWith("--"));
const selected = process.argv.slice(2).filter((value) => !value.startsWith("--"));
const port = await new Promise((resolve) => { const probe = createServer().listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => resolve(port)); }); });
const home = await mkdtemp(path.join(tmpdir(), "clean-video-ui-"));
const agentFlag = flags.find((value) => value.startsWith("--agent"));
const agent = agentFlag ? agentFlag.split("=")[1] || "codex" : null;
if (agent && !["codex", "claude"].includes(agent)) throw new Error("Use --agent=codex or --agent=claude.");
const stub = path.join(home, "bin");
await mkdir(stub);
for (const binary of ["codex", "claude"]) {
  await writeFile(path.join(stub, binary), `#!/bin/sh\necho 'The agent is disabled in UI tests. Run with --agent=codex or --agent=claude.' >&2\nexit 1\n`);
  await chmod(path.join(stub, binary), 0o755);
}
const env = {
  ...process.env,
  CLEAN_VIDEO_REGISTRY: path.join(home, "registry"),
  CLEAN_VIDEO_PROJECTS_DIR: path.join(home, "projects"),
  CLEAN_VIDEO_AGENT: agent || "codex",
  TEST_ORIGIN: `http://127.0.0.1:${port}`,
  PATH: agent ? process.env.PATH : `${stub}:${process.env.PATH}`,
};
await mkdir(env.CLEAN_VIDEO_PROJECTS_DIR, { recursive: true });

function run(args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: editor, env, ...options });
    const timer = options.timeout ? setTimeout(() => { output += `\nTimed out after ${options.timeout / 1000}s`; child.kill("SIGKILL"); }, options.timeout) : null;
    let output = "";
    child.stdout?.on("data", (chunk) => { output += chunk; });
    child.stderr?.on("data", (chunk) => { output += chunk; });
    child.on("exit", (code) => { clearTimeout(timer); resolve({ code: code ?? 1, output }); });
  });
}

const unit = flags.includes("--unit");
const tests = selected.length
  ? selected
  : (await Promise.all((await readdir(path.join(editor, "scripts"))).filter((name) => name.startsWith("test-")).map(async (name) => {
      if (agent) return name.startsWith("test-agent-") ? name : null;
      if (name.startsWith("test-agent-")) return null;
      return (await readFile(path.join(editor, "scripts", name), "utf8")).includes("chromium") === !unit ? name : null;
    }))).filter(Boolean).sort();
let server;
const results = [];
try {
  if (!unit && !flags.includes("--no-build")) {
    const build = await run(["scripts/run-app.mjs", "build"], { stdio: ["ignore", "pipe", "pipe"] });
    if (build.code) throw new Error("Build failed:\n" + build.output);
  }
  const serverLog = path.join(home, "server.log");
  if (!unit) { const log = openSync(serverLog, "a"); server = spawn(process.execPath, ["scripts/run-app.mjs", "start", "--port", String(port)], { cwd: editor, env, stdio: ["ignore", log, log], detached: true }); }
  const deadline = Date.now() + 60000;
  while (server) {
    try { if ((await fetch(`${env.TEST_ORIGIN}/api/editor/projects`)).ok) break; } catch {}
    if (Date.now() > deadline) throw new Error("Editor did not start:\n" + await readFile(serverLog, "utf8").catch(() => ""));
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  for (const name of tests) {
    const started = Date.now();
    const { code, output } = await run([path.join(editor, "scripts", name)], { cwd: repository, stdio: ["ignore", "pipe", "pipe"], timeout: agent ? 900000 : 180000 });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    results.push({ name, code });
    console.log(`${code ? "FAIL" : "PASS"} ${name} (${seconds}s)`);
    if (code) console.log(output.split("\n").filter((line) => !/^\s+at /.test(line)).slice(-25).join("\n"));
  }
} finally {
  if (server) try { process.kill(-server.pid, "SIGTERM"); } catch {}
  await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
const failed = results.filter((result) => result.code);
console.log(`${results.length - failed.length}/${results.length} tests passed`);
process.exitCode = failed.length ? 1 : 0;
