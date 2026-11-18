import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { cache, connection, requireOperator, root, run } from "../lib/runtime.mjs";

import { bridgeConfiguration, bridgeStatus } from "../lib/bridge.mjs";

const escape = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character]);
const service = `gui/${process.getuid()}/works.remotely.cleantake`;

async function waitFor(check, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error("The local runner did not become ready. Inspect the operator-runner logs.");
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

try {
  await requireOperator();
  const config = await connection();
  if (!config?.supabaseServiceKey || !config.runnerToken) throw new Error("Run setup-storage.mjs first.");
  const bridgeEnv = config.plannerUrl ? { ...process.env, CLEANTAKE_PLANNER_URL: config.plannerUrl, CLEANTAKE_PLANNER_TOKEN: config.runnerToken } : process.env;
  const bridge = bridgeConfiguration(bridgeEnv);
  const app = join(root, "github-app");
  const wrangler = join(app, "node_modules/.bin/wrangler");
  await run(wrangler, ["secret", "put", "RUNNER_TOKEN"], { cwd: app, input: config.runnerToken, timeout: 120000 });
  const deployed = await run(wrangler, ["deploy"], { cwd: app, timeout: 180000 });
  console.log(deployed.stdout);
  const health = await fetch(`${config.workerUrl}/api/jobs`, { headers: { Authorization: `Bearer ${config.runnerToken}` }, signal: AbortSignal.timeout(15000) });
  if (!health.ok || !Array.isArray(await health.json())) throw new Error("The deployed private job API did not pass its authenticated check.");
  const status = await bridgeStatus({ env: bridgeEnv });
  if (!status.connected) throw new Error(status.error);
  const current = spawnSync("launchctl", ["print", service], { encoding: "utf8" });
  const owned = [];
  const listeners = spawnSync("lsof", ["-t", "-iTCP:8790", "-sTCP:LISTEN"], { encoding: "utf8" });
  for (const value of listeners.stdout.trim().split("\n").filter(Boolean)) {
    const pid = Number(value);
    const command = spawnSync("ps", ["-p", value, "-o", "command="], { encoding: "utf8" }).stdout;
    const cwd = spawnSync("lsof", ["-a", "-p", value, "-d", "cwd", "-Fn"], { encoding: "utf8" }).stdout;
    if (!command.includes("scripts/serve.mjs") || !cwd.includes(app)) throw new Error("Port 8790 belongs to another application. It was not stopped.");
    const status = await (await fetch("http://127.0.0.1:8790/api/status")).json();
    if (status.runner.running || status.runner.busy) throw new Error("The runner is busy. Let it finish before reconnecting the service.");
    owned.push(pid);
  }
  if (current.status === 0) await run("launchctl", ["bootout", service]);
  for (const pid of owned) { try { process.kill(pid, "SIGTERM"); } catch (error) { if (error.code !== "ESRCH") throw error; } }
  await waitFor(async () => spawnSync("lsof", ["-t", "-iTCP:8790", "-sTCP:LISTEN"], { encoding: "utf8" }).status !== 0, 15000);
  const agents = join(homedir(), "Library/LaunchAgents");
  await mkdir(agents, { recursive: true });
  await mkdir(cache, { recursive: true, mode: 0o700 });
  const node = spawnSync("which", ["node"], { encoding: "utf8" }).stdout.trim();
  if (!node) throw new Error("Node is not installed on this Mac.");
  const environment = { HOME: homedir(), USER: process.env.USER,
    PATH: [dirname(process.execPath), join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":") };
  if (bridge.hosted) {
    environment.CLEANTAKE_PLANNER_URL = bridge.url;
    environment.CLEANTAKE_PLANNER_TOKEN = bridge.token;
  } else {
    for (const name of ["CODEX_BRIDGE_URL", "CODEX_BRIDGE_TOKEN", "OPENROUTER_API_KEY"]) if (process.env[name]) environment[name] = process.env[name];
  }
  const variables = Object.entries(environment).map(([key, value]) => `<key>${key}</key><string>${escape(value)}</string>`).join("");
  const plist = join(agents, "works.remotely.cleantake.plist");
  await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>works.remotely.cleantake</string><key>ProgramArguments</key><array><string>${escape(node)}</string><string>${escape(join(app, "scripts/serve.mjs"))}</string></array><key>WorkingDirectory</key><string>${escape(app)}</string><key>EnvironmentVariables</key><dict>${variables}</dict><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>StandardOutPath</key><string>${escape(join(cache, "server.log"))}</string><key>StandardErrorPath</key><string>${escape(join(cache, "server.stderr.log"))}</string></dict></plist>`, { mode: 0o600 });
  await run("launchctl", ["bootstrap", `gui/${process.getuid()}`, plist]);
  await waitFor(async () => {
    try {
      const status = await (await fetch("http://127.0.0.1:8790/api/status", { signal: AbortSignal.timeout(3000) })).json();
      return status.bridge.connected && status.runner.connected;
    } catch { return false; }
  }, 45000);
  console.log("Cleantake is connected: http://127.0.0.1:8790 . The Mac runner starts at login and processes authorized new-PR jobs.");
} catch (error) { console.error(error.message); process.exitCode = 1; }
