import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { planning } from "../profile.mjs";
import { requestCodexJSON } from "../src/codex-bridge.mjs";
export { profile } from "../profile.mjs";

export const root = fileURLToPath(new URL("../../", import.meta.url));
export const skill = join(root, "skills/cleantake");
export const cache = join(homedir(), ".cache/cleantake/operator-runner");
export const python = join(homedir(), ".cache/cleantake/venv/bin/python");
export const operator = JSON.parse(await readFile(new URL("../operator.json", import.meta.url), "utf8"));
export const activity = { login: false, production: false };
const children = new Set();
export function stopChildren() { for (const child of children) { try { process.kill(-child.pid, "SIGTERM"); } catch {} } }

export async function environment() {
  const names = ["PATH", "HOME", "USER", "LOGNAME", "CODEX_HOME", "LANG", "LC_ALL", "TZ", "SSL_CERT_FILE", "SSL_CERT_DIR", "HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "NO_PROXY"];
  const env = Object.fromEntries(names.filter(name => process.env[name] !== undefined).map(name => [name, process.env[name]]));
  const temporary = join(cache, "tmp");
  await mkdir(temporary, { recursive: true, mode: 0o700 });
  return { ...env, TMPDIR: temporary, TMP: temporary, TEMP: temporary, DO_NOT_TRACK: "1" };
}

export async function run(binary, args, options = {}) {
  const env = options.env ?? await environment();
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { cwd: options.cwd ?? root, env, detached: true, stdio: ["pipe", "pipe", "pipe"] });
    children.add(child);
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      try { process.kill(-child.pid, "SIGTERM"); } catch {}
    }, options.timeout ?? 30000);
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr = (stderr + chunk).slice(-16000); });
    child.on("error", error => { children.delete(child); clearTimeout(timeout); reject(new Error(`${basename(binary)} could not start: ${error.code}`)); });
    child.on("close", code => {
      children.delete(child);
      clearTimeout(timeout);
      if (code !== 0 && !options.allowFailure) reject(Object.assign(new Error(`${basename(binary)} ${args[0]} failed (${code ?? "timeout"}): ${stderr.slice(-1400)}`), { stdout, stderr }));
      else resolve({ code, stdout, stderr });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(options.input);
  });
}

export async function github(path) {
  const env = await environment();
  for (const name of ["GH_TOKEN", "GITHUB_TOKEN"]) if (process.env[name]) env[name] = process.env[name];
  return JSON.parse((await run("gh", ["api", path], { env })).stdout);
}

export async function requireOperator() {
  const user = await github("user");
  if (user.id !== operator.githubId || user.login !== operator.githubLogin) throw new Error(`Sign in to GitHub as ${operator.githubLogin} on this Mac.`);
  return { name: operator.name, githubLogin: user.login };
}

export async function chatgptStatus() {
  if (process.env.CLEANTAKE_PLANNER_URL || process.env.CLEANTAKE_PLANNER_TOKEN) {
    return { connected: Boolean(process.env.CLEANTAKE_PLANNER_URL && process.env.CLEANTAKE_PLANNER_TOKEN), provider: "Hosted CleanTake planner", remote: true };
  }
  if (process.env.CODEX_BRIDGE_URL || process.env.CODEX_BRIDGE_TOKEN) {
    return { connected: Boolean(process.env.CODEX_BRIDGE_URL && process.env.CODEX_BRIDGE_TOKEN), provider: "Private Codex bridge", remote: true };
  }
  const result = await run("codex", ["login", "status"], { allowFailure: true });
  return { connected: result.code === 0 && /logged in using chatgpt/i.test(result.stdout + result.stderr), provider: "Codex ChatGPT login" };
}

export async function connection() {
  try { return JSON.parse(await readFile(join(cache, "connection.json"), "utf8")); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

export async function saveJSON(path, value) {
  await writeFile(path, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
}

export async function voiceKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  const contents = await readFile(join(root, ".env"), "utf8");
  const value = contents.match(/^\s*(?:export\s+)?ELEVENLABS_API_KEY\s*=\s*(.*?)\s*$/m)?.[1]?.replace(/^(["'])(.*)\1$/, "$2");
  if (!value) throw new Error("Set ELEVENLABS_API_KEY in the project .env with access to the configured narration voice.");
  return value;
}

/** Serializes this Mac's production jobs. A killed process leaves a lock for the operator to inspect. */
export async function serial(operation) {
  await mkdir(cache, { recursive: true, mode: 0o700 });
  const lock = join(cache, "active.lock");
  try { await mkdir(lock, { mode: 0o700 }); }
  catch (error) { if (error.code === "EEXIST") throw new Error(`A job is already active. Inspect ${lock}/pid before removing a stale lock.`); throw error; }
  try {
    await writeFile(join(lock, "pid"), String(process.pid), { mode: 0o600 });
    return await operation();
  } finally { await rm(lock, { recursive: true, force: true }); }
}

export async function codexJSON(prompt, schema) {
  if (process.env.CODEX_BRIDGE_URL || process.env.CODEX_BRIDGE_TOKEN) {
    // Fail closed when either setting is missing; never silently spend another account.
    return requestCodexJSON(prompt, schema, {
      url: process.env.CODEX_BRIDGE_URL, token: process.env.CODEX_BRIDGE_TOKEN,
      reasoningEffort: planning.reasoningEffort,
    });
  }
  const status = await chatgptStatus();
  if (!status.connected) throw new Error("Connect ChatGPT on the local control page. API fallback is disabled.");
  const env = await environment();
  const temporary = await mkdtemp(join(env.TMPDIR, "model-"));
  try {
    const schemaPath = join(temporary, "schema.json");
    const resultPath = join(temporary, "result.json");
    await saveJSON(schemaPath, schema);
    const settings = [
      `model="${planning.model}"`, `model_reasoning_effort="${planning.reasoningEffort}"`,
      "model_provider=\"openai\"", "forced_login_method=\"chatgpt\"", "web_search=\"disabled\"",
      "project_doc_max_bytes=0", "mcp_servers={}", "shell_environment_policy.inherit=\"none\"",
      ...["shell_tool", "multi_agent", "multi_agent_v2", "plugins", "hooks", "skill_search"].map(name => `features.${name}=false`),
    ].flatMap(value => ["-c", value]);
    const result = await run("codex", [
      "exec", "--ignore-user-config", "--ignore-rules", "--strict-config", ...settings,
      "--ephemeral", "--skip-git-repo-check", "--sandbox", "read-only", "--json",
      "--output-schema", schemaPath, "--output-last-message", resultPath, "-",
    ], { cwd: temporary, env, input: prompt, timeout: 240000 });
    const events = result.stdout.split("\n").filter(Boolean).map(line => JSON.parse(line));
    if (!events.some(event => event.type === "turn.completed") || events.some(event => event.type === "turn.failed")) throw new Error("The ChatGPT turn did not complete.");
    if (events.some(event => ["command_execution", "file_change", "mcp_tool_call", "web_search"].includes(event.item?.type))) throw new Error("The model attempted unexpected tool activity.");
    return { value: JSON.parse(await readFile(resultPath, "utf8")), usage: events.findLast(event => event.type === "turn.completed").usage };
  } finally { await rm(temporary, { recursive: true, force: true }); }
}
