import { spawn } from "node:child_process";
await import("./environment.mjs");
const mode = process.argv[2] || "dev";
const args = process.argv.slice(3);
const children = [];
function start(command, args, required = true) {
  const child = spawn(command, args, { stdio: "inherit", env: process.env });
  children.push(child);
  child.on("error", (error) => {
    if (required) {
      console.error(error.message);
      shutdown();
      process.exitCode = 1;
    }
  });
  child.on("exit", (code) => {
    if (code && required) {
      shutdown(child);
      process.exitCode = code;
    }
  });
  return child;
}
function shutdown(except) {
  for (const child of children) if (child !== except) child.kill("SIGTERM");
}
async function reachable(url) {
  try {
    return (
      await fetch(url, {
        signal: AbortSignal.timeout(1000),
        headers: {
          "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0",
        },
      })
    ).ok;
  } catch {
    return false;
  }
}
if (!(await reachable("http://127.0.0.1:11434/api/version")))
  start("ollama", ["serve"], false);
if (!(await reachable("http://127.0.0.1:5293/health")))
  start(process.execPath, ["scripts/media-engine.mjs"]);
start(process.execPath, ["scripts/run-framework.mjs", mode, ...args]);
start(process.execPath, ["scripts/project-observer.mjs"]);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => shutdown());

async function initialize() {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await reachable("http://127.0.0.1:5292/api/health")) {
      const response = await fetch("http://127.0.0.1:5292/api/initialize", { method: "POST", headers: { "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" } });
      if (!response.ok) throw new Error("Workspace initialization failed");
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Editor did not start");
}
void initialize().catch((error) => { console.error(error.message); shutdown(); process.exitCode = 1; });
