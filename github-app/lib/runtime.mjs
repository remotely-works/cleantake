import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
export { profile } from "../profile.mjs";

/** Return the films folder: CLEANTAKE_PROJECTS, else the one saved by the plugin's `setup.sh --projects`, else ~/Cleantake-projects. */
function projectsFolder() {
  if (process.env.CLEANTAKE_PROJECTS) return process.env.CLEANTAKE_PROJECTS;
  try {
    const saved = JSON.parse(readFileSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "cleantake/config.json"), "utf8")).projects;
    if (saved) return saved;
  } catch {}
  return join(homedir(), "Cleantake-projects");
}

export const root = fileURLToPath(new URL("../../", import.meta.url));
export const skill = join(root, "plugin/skills/cleantake");
export const projects = projectsFolder();
export const cache = join(homedir(), ".cache/cleantake/operator-runner");
export const python = join(homedir(), ".cache/cleantake/venv/bin/python");
export const operator = JSON.parse(await readFile(new URL("../operator.json", import.meta.url), "utf8"));
export const activity = { production: false };
/** True inside the hosted renderer container, which has no local editor and no signed-in GitHub user. */
export const hosted = process.env.CLEANTAKE_HOSTED === "1";
const children = new Set();
export function stopChildren() { for (const child of children) { try { process.kill(-child.pid, "SIGTERM"); } catch {} } }

export async function environment() {
  const names = ["PATH", "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TZ", "SSL_CERT_FILE", "SSL_CERT_DIR", "HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "NO_PROXY", "CONTAINER", "PUPPETEER_EXECUTABLE_PATH", "PRODUCER_HEADLESS_SHELL_PATH"];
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

export async function connection() {
  if (hosted) return process.env.CLEANTAKE_WORKER_URL && process.env.RUNNER_TOKEN ? { workerUrl: process.env.CLEANTAKE_WORKER_URL, runnerToken: process.env.RUNNER_TOKEN } : null;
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
