import { existsSync } from "node:fs";
import path from "node:path";
import { atomic, json, meta, now } from "./storage.mjs";

function captureRelPath(directory, id) {
  for (const ext of [".png", ".svg", ".jpg", ".jpeg", ".webp"]) {
    const rel = `storyboard/captures/${id}${ext}`;
    if (existsSync(path.join(directory, rel))) return rel;
  }
  for (const ext of [".png", ".svg", ".jpg", ".jpeg", ".webp"]) {
    const rel = `assets/screens/${id}${ext}`;
    if (existsSync(path.join(directory, rel))) return rel;
  }
  return null;
}

/** Load canonical storyboard/screens.json and saved screen selection for a project. */
export async function readStoryboard(project) {
  const manifest = await json(path.join(project.directory, "storyboard/screens.json"));
  if (!manifest || !Array.isArray(manifest.screens)) {
    return { available: false, project: { id: project.id, name: project.name }, screens: [], selectedIds: [] };
  }
  const saved = await json(meta(project, "storyboard-selection.json"));
  const device = {
    kind: manifest.device?.kind || ((manifest.device?.width || 1280) > 700 ? "mac" : "ios"),
    width: manifest.device?.width || 1280,
    height: manifest.device?.height || 720,
    cornerRadius: manifest.device?.cornerRadius ?? 14,
  };
  const screens = manifest.screens.map((screen) => {
    const rel = captureRelPath(project.directory, screen.id);
    return {
      id: screen.id,
      title: screen.title || screen.id,
      flow: screen.flow || "",
      route: screen.route || "",
      release: screen.release || "",
      components: screen.components || screen.iosComponents || [],
      capture: rel,
      imageUrl: rel ? `/api/editor/projects/${project.id}/files/${rel.split("/").map(encodeURIComponent).join("/")}` : null,
    };
  });
  const validIds = new Set(screens.map((s) => s.id));
  const selectedIds = Array.isArray(saved?.selectedIds)
    ? saved.selectedIds.filter((id) => validIds.has(id))
    : screens.map((s) => s.id);
  return {
    available: true,
    project: { id: project.id, name: project.name },
    app: manifest.app || project.name,
    repository: manifest.repository || "",
    platform: manifest.platform || "",
    window: manifest.window || "",
    device,
    screens,
    selectedIds,
    updatedAt: saved?.updatedAt || null,
  };
}

/** Persist non-destructive screen selection (which mapped screens to include in the film). */
export async function saveStoryboardSelection(project, selectedIds) {
  const board = await readStoryboard(project);
  if (!board.available) throw Object.assign(new Error("Project has no storyboard/screens.json"), { status: 404 });
  if (!Array.isArray(selectedIds)) throw Object.assign(new Error("selectedIds must be an array"), { status: 400 });
  const validIds = new Set(board.screens.map((s) => s.id));
  const cleaned = [...new Set(selectedIds.filter((id) => typeof id === "string" && validIds.has(id)))];
  const record = { selectedIds: cleaned, updatedAt: now() };
  await atomic(meta(project, "storyboard-selection.json"), record);
  return { ...board, ...record };
}
