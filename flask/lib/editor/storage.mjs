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
import { existsSync } from "node:fs";
import path from "node:path";
import { parseHTML } from "linkedom";
import { fileURLToPath } from "node:url";

export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
export const registry = path.join(root, ".flask-editor");
export const projectsRoot =
  process.env.FLASK_PROJECTS_DIR || path.join(root, "projects");
export const engine = existsSync(
  path.join(root, "node_modules/.bin/hyperframes"),
)
  ? path.join(root, "node_modules/.bin/hyperframes")
  : path.join(root, "skills/cleantake/node_modules/.bin/hyperframes");
export const skill = path.join(root, "skills/cleantake");
export const engineVersion = "0.9.23";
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
    typeof value === "string" ? value : JSON.stringify(value, null, 2),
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
  return path.join(project.directory, ".flask", name);
}
export async function listProjects() {
  await mkdir(registry, { recursive: true });
  return await json(path.join(registry, "projects.json"), []);
}
export function projectFolder(project) {
  const directory = path.dirname(project.directory);
  return {
    id: createHash("sha256").update(directory).digest("hex").slice(0, 16),
    name: path.relative(projectsRoot, directory) === "" ? "Assets" : path.basename(directory),
  };
}
export async function getProject(id) {
  const project = (await listProjects()).find((p) => p.id === id);
  if (!project) throw new Error("Project not found");
  if (project.engineVersion !== engineVersion)
    throw new Error(
      `Project requires HyperFrames ${project.engineVersion}; this workspace provides ${engineVersion}.`,
    );
  return project;
}
export async function registerProject(directory, name) {
  await mkdir(directory, { recursive: true });
  directory = await realpath(directory);
  if (
    !inside(root, directory) &&
    !inside(await realpath(projectsRoot), directory)
  )
    throw new Error("Project must be inside the configured workspace");
  if (!existsSync(path.join(directory, "index.html")))
    throw new Error("Project needs index.html");
  const all = await listProjects();
  const existing = all.find((p) => p.directory === directory);
  if (existing) {
    await getProject(existing.id);
    if (!(await busy(existing))) {
      const current = await json(meta(existing, "current.json"));
      if (current?.signature !== (await signature(existing)))
        await checkpoint(existing, "Updated by Clippy");
    }
    return existing;
  }
  const project = {
    id: uid(),
    name: name || path.basename(directory),
    directory,
    engineVersion,
    catalogRevision: (await catalog()).revision,
    createdAt: now(),
  };
  await atomic(meta(project, "project.json"), project);
  await atomic(path.join(registry, "projects.json"), [project, ...all]);
  await checkpoint(project, "Initial version");
  return project;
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
export async function signature(project) {
  const hash = createHash("sha256");
  for (const relative of await sourceFiles(project.directory)) {
    const file = path.join(project.directory, relative);
    const info = await stat(file);
    hash.update(relative + " " + info.size + " " + info.mtimeMs);
    if (/\.(html|css|js|json)$/.test(relative))
      hash.update(await readFile(file));
  }
  return hash.digest("hex");
}
export async function allMessages(project) {
  try {
    return (await readFile(meta(project, "messages.jsonl"), "utf8"))
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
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
}
async function versionDimensions(directory) {
  const { document } = parseHTML(await readFile(path.join(directory, "index.html"), "utf8"));
  const root = document.querySelector("[data-composition-id]");
  return {
    duration: Number(root?.getAttribute("data-duration")) || 0,
    width: Number(root?.getAttribute("data-width")) || 1920,
    height: Number(root?.getAttribute("data-height")) || 1080,
  };
}
export async function checkpoints(project) {
  const directory = meta(project, "checkpoints");
  if (!existsSync(directory)) return [];
  const result = [];
  for (const name of await readdir(directory)) {
    const entry = await json(path.join(directory, name, "checkpoint.json"));
    if (entry) result.push(entry.duration !== undefined ? entry : { ...entry, ...await versionDimensions(path.join(directory, name, "source")) });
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
  return render;
}
export async function checkpoint(project, label, runId = null) {
  const id = uid(),
    directory = meta(project, "checkpoints/" + id);
  await mkdir(path.join(directory, "source"), { recursive: true });
  for (const relative of await sourceFiles(project.directory)) {
    const dest = path.join(directory, "source", relative);
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(path.join(project.directory, relative), dest);
  }
  const entry = {
    id,
    label,
    runId,
    at: now(),
    signature: await signature(project),
    engineVersion,
    catalogRevision: project.catalogRevision,
    ...await versionDimensions(project.directory),
    brief: await json(meta(project, "brief.json"), { revision: null, text: "", choices: [] }),
  };
  await atomic(path.join(directory, "checkpoint.json"), entry);
  await atomic(meta(project, "current.json"), entry);
  return entry;
}
export async function restoreSource(project, id) {
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error("Invalid checkpoint");
  const directory = meta(project, "checkpoints/" + id + "/source");
  if (!existsSync(directory)) throw new Error("Checkpoint not found");
  for (const relative of await sourceFiles(project.directory))
    await rm(path.join(project.directory, relative));
  await cp(directory, project.directory, { recursive: true });
}
export async function catalog() {
  const value = await json(path.join(skill, "references/catalog.json"));
  return {
    engineVersion,
    categories: Object.fromEntries(
      Object.entries(value.categories).map(([key, value]) => [key, value.keep]),
    ),
    revision: createHash("sha256")
      .update(JSON.stringify(value.categories))
      .digest("hex"),
  };
}
