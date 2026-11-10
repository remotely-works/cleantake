import path from "node:path";
import { createHash } from "node:crypto";
import { readdir, readFile, stat, mkdir, writeFile, rm } from "node:fs/promises";
import { acquire, release, atomic, json, uid, now, listProjects, projectFolder, safeFile } from "./storage.mjs";

export const templatesDirectory = (project) => path.join(path.dirname(project.directory), "templates");
function templateData(input) {
  if (!["brief", "brand"].includes(input.kind)) throw new Error("Choose a brief or brand template.");
  if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 100) throw new Error("Name the template (up to 100 characters).");
  if (typeof input.text !== "string" || !input.text.trim() || input.text.length > 32000) throw new Error("Add template text (up to 32000 characters).");
  return { schema: 2, kind: input.kind, name: input.name.trim(), text: input.text.trim() };
}
async function packageFiles(directory, prefix = "") {
  const result = [];
  for (const entry of await readdir(path.join(directory, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) result.push(...await packageFiles(directory, relative));
    else if (entry.isFile()) result.push({ path: relative, size: (await stat(path.join(directory, relative))).size });
  }
  return result.sort((a, b) => a.path.localeCompare(b.path));
}
async function readPackage(project, file) {
  const directory = path.join(templatesDirectory(project), file);
  const files = await packageFiles(directory);
  const manifest = await json(path.join(directory, "template.json"), {});
  const entry = manifest.entry || ["BRAND.md", "BRIEF.md", "README.md"].find((name) => files.some((item) => item.path === name));
  if (!entry) throw new Error("A template package needs BRAND.md, BRIEF.md, or README.md.");
  const text = await readFile(await safeFile(directory, entry), "utf8");
  const kind = manifest.kind || (entry === "BRIEF.md" ? "brief" : "brand");
  const name = manifest.name || text.match(/^#\s+(.+)$/m)?.[1] || file;
  const id = /^[a-f0-9]{16}$/.test(manifest.id) ? manifest.id : createHash("sha256").update(file).digest("hex").slice(0, 16);
  return { ...templateData({ kind, name, text }), id, file, entry, directory, files, folder: projectFolder(project), projectId: project.id };
}
export async function briefTemplates(project) {
  const directory = templatesDirectory(project);
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const result = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    try {
      if (entry.isDirectory()) result.push(await readPackage(project, entry.name));
      else if (entry.isFile() && entry.name.endsWith(".json")) {
        const saved = await json(path.join(directory, entry.name));
        const id = /^[a-f0-9]{16}$/.test(saved.id) ? saved.id : createHash("sha256").update(entry.name).digest("hex").slice(0, 16);
        result.push({ ...templateData(saved), id, file: entry.name, folder: projectFolder(project), projectId: project.id });
      }
    } catch {}
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
export async function allBriefTemplates() {
  const folders = new Map((await listProjects()).map((project) => [path.dirname(project.directory), project]));
  return (await Promise.all([...folders.values()].map(briefTemplates))).flat();
}
export async function templateFile(project, id, relative) {
  const template = (await briefTemplates(project)).find((item) => item.id === id);
  if (!template?.directory || !template.files.some((file) => file.path === relative)) throw new Error("Template file not found.");
  return safeFile(template.directory, relative);
}
export async function saveBriefTemplate(project, input) {
  const template = { ...templateData(input), id: uid(), at: now() };
  const source = input.sourceTemplateId && (await briefTemplates(project)).find((item) => item.id === input.sourceTemplateId);
  if (input.sourceTemplateId && !source) throw new Error("This template is no longer available.");
  const files = input.files || (source?.files ? await Promise.all(source.files.filter((file) => file.path !== "template.json" && file.path !== source.entry).map(async (file) => ({ path: file.path, content: (await readFile(await templateFile(project, source.id, file.path))).toString("base64") }))) : []);
  if (!Array.isArray(files) || files.length > 200) throw new Error("A template can contain up to 200 files.");
  let size = 0;
  const contents = files.map((file) => {
    if (typeof file.path !== "string" || file.path.split(/[\\/]/).some((part) => !part || part.startsWith(".")) || path.isAbsolute(file.path)) throw new Error("Invalid template file path.");
    if (typeof file.content !== "string") throw new Error("Invalid template file.");
    const bytes = Buffer.from(file.content, "base64"); size += bytes.length;
    if (size > 32 * 1024 * 1024) throw new Error("Template packages must be under 32 MB.");
    return { path: file.path, bytes };
  });
  const run = { id: uid(), kind: "template", status: "working", at: now(), pid: process.pid };
  await acquire(project, run);
  const file = template.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + template.id;
  const directory = path.join(templatesDirectory(project), file);
  let status = "failed";
  try {
    for (const item of contents) {
      const target = path.join(directory, item.path);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, item.bytes);
    }
    const entry = input.entry || (template.kind === "brand" ? "BRAND.md" : "BRIEF.md");
    if (entry.split(/[\\/]/).some((part) => !part || part.startsWith(".")) || path.isAbsolute(entry)) throw new Error("Invalid template entry point.");
    await atomic(path.join(directory, entry), template.text);
    await atomic(path.join(directory, "template.json"), { schema: 2, id: template.id, kind: template.kind, name: template.name, entry });
    const result = await readPackage(project, file);
    status = "completed";
    return result;
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  } finally { await release(project, { ...run, status, endedAt: now() }); }
}
