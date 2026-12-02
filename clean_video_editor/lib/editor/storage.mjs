import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  readdir,
  stat,
  realpath,
  appendFile,
  rm,
  cp,
} from "node:fs/promises";
import { existsSync, createReadStream, readFileSync } from "node:fs";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
export const registry = process.env.CLEAN_VIDEO_REGISTRY || path.join(root, ".clean-video-editor");

/** Return the films folder: CLEANTAKE_PROJECTS, else the one saved by `setup.sh --projects`, else ~/Cleantake-projects. */
function projectsFolder() {
  if (process.env.CLEANTAKE_PROJECTS) return process.env.CLEANTAKE_PROJECTS;
  const config = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "cleantake/config.json");
  try {
    const saved = JSON.parse(readFileSync(config, "utf8")).projects;
    if (saved) return saved;
  } catch {}
  return path.join(os.homedir(), "Cleantake-projects");
}
export const projectsRoot = projectsFolder();
const editorRoot = path.join(root, "clean_video_editor");

/** Locate a workspace dependency (supporting NANOFRAMES_DIR override for local development). */
export function pinnedDependency(name) {
  if (name === "nanoframes" && process.env.NANOFRAMES_DIR) {
    const override = path.resolve(process.env.NANOFRAMES_DIR);
    if (existsSync(path.join(override, "cli.mjs"))) return override;
  }
  for (let parent = editorRoot; ; parent = path.dirname(parent)) {
    const manifest = path.join(parent, "node_modules", name, "package.json");
    if (existsSync(manifest)) return path.dirname(manifest);
    if (path.dirname(parent) === parent) throw new Error(`Missing ${name}; run npm install`);
  }
}

export const engineName = "nanoframes";
export const engineRoot = pinnedDependency("nanoframes");
export const engineVersion = JSON.parse(readFileSync(path.join(engineRoot, "package.json"), "utf8")).version;
export const engine = path.join(engineRoot, "cli.mjs");
export const engineSrcDir = path.join(engineRoot, "src");
export const engineKitsDir = path.join(engineRoot, "kits");
export const skill = process.env.CLEANTAKE_SKILL || path.join(root, "plugin/skills/cleantake");

let engineModulesPromise = null;
/** Dynamically import Nanoframes core helpers from the resolved engine package. */
export function loadEngineModules() {
  if (!engineModulesPromise) {
    engineModulesPromise = Promise.all([
      import(pathToFileURL(path.join(engineSrcDir, "timeline.js")).href),
      import(pathToFileURL(path.join(engineSrcDir, "film-plan.mjs")).href),
      import(pathToFileURL(path.join(engineSrcDir, "speech-cues.js")).href),
      import(pathToFileURL(path.join(engineSrcDir, "render-record.mjs")).href),
      import(pathToFileURL(path.join(engineRoot, "workflow/check.mjs")).href),
    ]).then(([timeline, filmPlan, speechCues, renderRecord, check]) => ({
      compile: timeline.compile,
      at: timeline.at,
      loadFilmPlan: filmPlan.loadFilmPlan,
      groupCaptionLines: speechCues.groupCaptionLines,
      placeWords: speechCues.placeWords,
      resolveCutaway: speechCues.resolveCutaway,
      fileHash: renderRecord.fileHash,
      checkFilm: check.checkFilm,
    }));
  }
  return engineModulesPromise;
}

export const uid = () => randomUUID().replaceAll("-", "").slice(0, 16);
export const now = () => new Date().toISOString();

export async function json(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return fallback;
    throw e;
  }
}

export async function atomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = file + "." + uid() + ".tmp";
  await writeFile(
    temporary,
    Buffer.isBuffer(value) || typeof value === "string" ? value : JSON.stringify(value, null, 2),
  );
  await rename(temporary, file);
}

export function inside(base, target) {
  const relative = path.relative(base, target);
  return (
    relative === "" ||
    (!relative.startsWith(".." + path.sep) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}

export async function safeFile(directory, relative) {
  if (
    String(relative)
      .split(/[\\/]/)
      .some((part) => part.startsWith("."))
  )
    throw new Error("Private project files are not served");
  const target = path.resolve(directory, relative);
  if (!inside(directory, target))
    throw new Error("File is outside the project");
  const resolved = await realpath(target);
  if (!inside(await realpath(directory), resolved))
    throw new Error("File is outside the project");
  return resolved;
}

export function meta(project, name = "") {
  return path.join(project.directory, ".clean-video", name);
}

export async function listProjects() {
  return await json(path.join(registry, "projects.json"), []);
}

export function projectFolder(project) {
  if (project.folder) return project.folder;
  const directory = path.dirname(project.directory);
  return {
    id: createHash("sha256").update(directory).digest("hex").slice(0, 16),
    name: path.relative(projectsRoot, directory) === "" ? "Assets" : path.basename(directory),
  };
}

export async function getProject(id) {
  const project = (await listProjects()).find((p) => p.id === id);
  if (!project || project.deletedAt) throw Object.assign(new Error("Project not found"), { status: 404 });
  if (project.engineVersion !== engineVersion || (project.engine && project.engine !== engineName))
    throw new Error(
      `Project requires ${project.engine || "hyperframes"} ${project.engineVersion}; this workspace provides ${engineName} ${engineVersion}.`,
    );
  return project;
}

export async function registerProject(directory, name) {
  await mkdir(directory, { recursive: true });
  directory = await realpath(directory);
  await mkdir(projectsRoot, { recursive: true });
  if (!inside(await realpath(projectsRoot), directory))
    throw new Error(`Project must be inside the projects folder ${projectsRoot}`);
  if (!existsSync(path.join(directory, "film.mjs")) || !existsSync(path.join(directory, "edit/shot-plan.json")))
    throw new Error("Project needs film.mjs and edit/shot-plan.json");
  return updateRegistry(async (all) => {
    const existing = all.find((p) => p.directory === directory);
    if (existing) {
      const current = await json(meta(existing, "current.json"));
      if (!await busy(existing) && current?.signature !== await signature(existing)) {
        const { beginChange, completeChange } = await import("./changes.mjs");
        const run = await beginChange(existing, { kind: "external", text: "Updated outside editor", checkpointId: current?.id }, { protect: false });
        try { await completeChange(existing, run); }
        catch (error) { await release(existing, { ...run, status: "failed", error: error.message }); throw error; }
      }
      return { projects: all, result: existing };
    }
    const project = {
      id: uid(),
      name: name || path.basename(directory),
      directory,
      engine: engineName,
      engineVersion,
      catalogRevision: (await catalog()).revision,
      createdAt: now(),
    };
    await atomic(meta(project, "project.json"), project);
    await checkpoint(project, "Initial version");
    return { projects: [project, ...all], result: project };
  });
}

async function updateRegistry(update) {
  await mkdir(registry, { recursive: true });
  const lock = path.join(registry, "registry.lock");
  const deadline = Date.now() + 10000;
  while (true) {
    try { await mkdir(lock); break; }
    catch (error) { if (error.code !== "EEXIST" || Date.now() > deadline) throw error; await new Promise((resolve) => setTimeout(resolve, 20)); }
  }
  try {
    const { projects, result } = await update(await listProjects());
    await atomic(path.join(registry, "projects.json"), projects);
    return result;
  } finally { await rm(lock, { recursive: true, force: true }); }
}

export async function updateProject(id, patch) {
  return updateRegistry(async (projects) => {
    const current = projects.find((item) => item.id === id);
    if (!current) throw new Error("Project not found");
    const result = { ...current, ...patch, id };
    await atomic(meta(result, "project.json"), result);
    return { projects: projects.map((item) => item.id === id ? result : item), result };
  });
}

export async function sourceFiles(directory) {
  const result = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (
        entry.name.startsWith(".") ||
        [
          "node_modules",
          "out",
          "dist",
          "renders",
          "history",
          "evidence",
        ].includes(entry.name)
      )
        continue;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) result.push(path.relative(directory, full));
    }
  }
  await walk(directory);
  return result.sort();
}

const digests = new Map();
export async function signature(project) {
  const hash = createHash("sha256");
  for (const relative of await sourceFiles(project.directory)) {
    const file = path.join(project.directory, relative);
    const info = await stat(file);
    const stamp = `${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
    let cached = digests.get(file);
    if (cached?.stamp !== stamp) {
      const content = createHash("sha256");
      for await (const bytes of createReadStream(file)) content.update(bytes);
      cached = { stamp, digest: content.digest("hex") };
      digests.set(file, cached);
    }
    hash.update(relative + "\0" + cached.digest);
  }
  return hash.digest("hex");
}

export async function allMessages(project) {
  try {
    const entries = (await readFile(meta(project, "messages.jsonl"), "utf8")).trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
    const updates = new Map();
    const deleted = new Set(entries.filter((entry) => entry.role === "comment-delete").map((entry) => entry.commentId));
    for (const entry of entries) if (entry.role === "comment-update") updates.set(entry.commentId, entry.patch);
    return entries.filter((entry) => entry.role !== "comment-update" && !deleted.has(entry.id)).map((entry) => updates.has(entry.id) ? { ...entry, ...updates.get(entry.id) } : entry);
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
}

export async function messages(project) {
  const hidden = new Set((await json(meta(project, "chat-history.json"), { hiddenIds: [] })).hiddenIds);
  return (await allMessages(project)).filter((entry) => !hidden.has(entry.id));
}

export async function message(project, body) {
  if (body.role === "user") {
    const history = await json(meta(project, "chat-history.json"));
    if (history?.redo?.length) await atomic(meta(project, "chat-history.json"), { ...history, redo: [] });
  }
  await mkdir(meta(project), { recursive: true });
  const entry = { id: uid(), at: now(), ...body };
  await appendFile(
    meta(project, "messages.jsonl"),
    JSON.stringify(entry) + "\n",
  );
  const { publishState } = await import("./project-state.mjs");
  await publishState(project, true);
  return entry;
}

export async function runState(project) {
  return await json(meta(project, "run.json"));
}

export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function busy(project) {
  return existsSync(meta(project, "writer.lock"));
}

export async function requireIdle(project) {
  if (await busy(project)) {
    const e = new Error(
      "Clippy is working. Send a message or cancel before changing this project.",
    );
    e.status = 423;
    throw e;
  }
}

export async function acquire(project, run) {
  await mkdir(meta(project), { recursive: true });
  try {
    await mkdir(meta(project, "writer.lock"));
  } catch (e) {
    if (e.code === "EEXIST") {
      e.status = 423;
      e.message = "Clippy is already working on this project";
    }
    throw e;
  }
  await atomic(meta(project, "run.json"), run);
}

export async function release(project, run) {
  await atomic(meta(project, "run.json"), run);
  await rm(meta(project, "writer.lock"), { recursive: true, force: true });
  const { refresh } = await import("./preview.mjs");
  await refresh(project);
}

export async function versionDimensions(directory) {
  try {
    const { compile } = await loadEngineModules();
    const raw = JSON.parse(await readFile(path.join(directory, "edit/shot-plan.json"), "utf8"));
    const plan = compile(raw);
    const fps = plan.rate[0] / plan.rate[1];
    return {
      duration: Number((plan.length / fps).toFixed(6)),
      width: plan.size[0],
      height: plan.size[1],
    };
  } catch {
    return { duration: 0, width: 1920, height: 1080 };
  }
}

export async function checkpoints(project, { provisional = false } = {}) {
  const directory = meta(project, "checkpoints");
  if (!existsSync(directory)) return [];
  const result = [];
  for (const name of await readdir(directory)) {
    const entry = await json(path.join(directory, name, "checkpoint.json"));
    if (entry && (provisional || !entry.provisional)) {
      result.push(entry.duration !== undefined ? entry : { ...entry, ...await versionDimensions(path.join(directory, name, "source")) });
    }
  }
  return result.sort((a, b) => b.at.localeCompare(a.at));
}

export async function recordExport(project, file, checkpointId) {
  const output = meta(project, "exports/" + checkpointId + ".mp4");
  await mkdir(path.dirname(output), { recursive: true });
  if (path.resolve(file) !== output) await cp(file, output);
  const render = { file: output, at: now(), checkpointId };
  const versionFile = meta(project, "checkpoints/" + checkpointId + "/checkpoint.json");
  await atomic(versionFile, { ...(await json(versionFile)), render });
  await atomic(meta(project, "export.json"), render);
  const { publishState } = await import("./project-state.mjs");
  await publishState(project, true);
  return render;
}

/** Attach a completed MP4 inside the project to its current version, under the writer lock. */
export async function attachRender(project, file, expectedPlan) {
  const resolved = await safeFile(project.directory, path.relative(project.directory, path.resolve(project.directory, file)));
  if (path.extname(resolved).toLowerCase() !== ".mp4") throw new Error("The completed render must be an MP4");
  const run = { id: uid(), kind: "attach-render", status: "working", at: now(), pid: process.pid };
  await acquire(project, run);
  let status = "failed";
  try {
    const current = await json(meta(project, "current.json"));
    if (expectedPlan !== undefined && await readFile(path.join(project.directory, "edit/shot-plan.json"), "utf8") !== expectedPlan)
      throw new Error("The selected candidate differs from the editor timeline");
    const { stdout } = await promisify(execFile)("ffprobe", [
      "-v", "error", "-select_streams", "v:0", "-show_entries",
      "stream=duration,avg_frame_rate:format=duration", "-of", "json", resolved,
    ]);
    const probe = JSON.parse(stdout);
    const video = probe.streams?.[0];
    const [frames, seconds] = (video?.avg_frame_rate || "").split("/").map(Number);
    const duration = Number(video?.duration) || Number(probe.format?.duration);
    const frameSeconds = frames > 0 && seconds > 0 ? seconds / frames : 1 / 30;
    const timelineDuration = current.duration ?? (await versionDimensions(project.directory)).duration;
    if (!video || !(duration > 0 && Math.abs(duration - timelineDuration) <= frameSeconds + 0.001))
      throw new Error("The render duration does not match the editor timeline");
    if (current.signature !== await signature(project)) throw new Error("The project changed since its last checkpoint");
    const render = await recordExport(project, resolved, current.id);
    status = "completed";
    return render;
  } finally { await release(project, { ...run, status, endedAt: now() }); }
}

export async function checkpoint(project, label, runId = null, { provisional = false } = {}) {
  const id = uid(),
    directory = meta(project, "checkpoints/" + id);
  await mkdir(path.join(directory, "source"), { recursive: true });
  for (const relative of await sourceFiles(project.directory)) {
    const dest = path.join(directory, "source", relative);
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(path.join(project.directory, relative), dest, { preserveTimestamps: true });
  }
  const entry = {
    id,
    label,
    ...(provisional ? { provisional: true } : {}),
    runId,
    at: now(),
    signature: await signature(project),
    engine: engineName,
    engineVersion,
    catalogRevision: project.catalogRevision,
    ...await versionDimensions(project.directory),
    projectState: Object.fromEntries(await Promise.all(["brief.json", "workflows.json", "layer-names.json"].map(async (name) => [name, await json(meta(project, name))]))),
  };
  await atomic(path.join(directory, "checkpoint.json"), entry);
  if (!provisional) await atomic(meta(project, "current.json"), entry);
  return entry;
}

export async function restoreSource(project, id) {
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error("Invalid checkpoint");
  const directory = meta(project, "checkpoints/" + id + "/source");
  if (!existsSync(directory)) throw new Error("Checkpoint not found");
  const restored = new Set(await sourceFiles(directory));
  await cp(directory, project.directory, { recursive: true, preserveTimestamps: true });
  for (const relative of await sourceFiles(project.directory))
    if (!restored.has(relative)) await rm(path.join(project.directory, relative));
  const saved = await json(meta(project, "checkpoints/" + id + "/checkpoint.json"));
  if (saved?.projectState) for (const [name, value] of Object.entries(saved.projectState)) {
    if (!["brief.json", "workflows.json", "layer-names.json"].includes(name)) continue;
    if (value === null) await rm(meta(project, name), { force: true });
    else await atomic(meta(project, name), value);
  }
}

export async function catalog() {
  const categories = {
    treatments: ["nf-wipe", "nf-iris", "nf-push", "nf-focus"],
    motion: ["connectPoses", "handoff2D", "spring", "cameraTransform", "pointerArc", "tapPulse", "maskReveal"],
    kits: ["ios-ui-kit", "macos-ui-kit", "storyboard-push-pull"],
  };
  return {
    engine: engineName,
    engineVersion,
    categories,
    revision: createHash("sha256").update(JSON.stringify(categories)).digest("hex"),
  };
}
