import path from "node:path";
import { assetList, refresh } from "./preview.mjs";
import { checkpoints, messages, meta, safeFile } from "./storage.mjs";

export async function resolveReferences(project, references = []) {
  if (!Array.isArray(references)) throw new Error("Invalid chat references");
  if (!references.length) return [];
  const [assets, preview, annotations, versions] = await Promise.all([
    assetList(project), refresh(project), messages(project), checkpoints(project),
  ]);
  const resolved = [];
  for (const reference of references) {
    if (!reference || typeof reference.id !== "string") throw new Error("Invalid chat reference");
    if (resolved.some((item) => item.kind === reference.kind && item.id === reference.id)) continue;
    let context;
    if (reference.kind === "asset") {
      const asset = assets.find((item) => item.path === reference.id);
      if (!asset) throw new Error("Referenced asset no longer exists");
      context = { label: asset.name.replace(/^[a-f0-9]{16}-/, ""), asset, file: await safeFile(project.directory, asset.path) };
    } else if (reference.kind === "annotation") {
      const annotation = annotations.find((item) => item.id === reference.id && item.role === "comment");
      if (!annotation) throw new Error("Referenced annotation no longer exists");
      context = { label: annotation.text || "Recorded annotation", annotation };
      if (annotation.recording) context.recordingFile = await safeFile(meta(project, "recordings"), annotation.recording);
    } else if (reference.kind === "version") {
      const version = versions.find((item) => item.id === reference.id);
      if (!version) throw new Error("Referenced version no longer exists");
      context = { label: `v${versions.length - versions.indexOf(version)}: ${version.label}`, version, sourceDirectory: path.join(meta(project, "checkpoints"), version.id, "source"), readOnly: true };
    } else if (reference.kind === "scene") {
      const scene = preview.scenes.find((item) => item.id === reference.id);
      if (!scene) throw new Error("Referenced scene no longer exists");
      context = { label: scene.name, scene, revision: preview.revision };
    } else if (reference.kind === "layer") {
      const element = preview.elements.find((item) => item.id === reference.id);
      if (!element) throw new Error("Referenced layer no longer exists");
      context = { label: element.name, element, revision: preview.revision };
    } else throw new Error("Unknown chat reference type");
    resolved.push({ kind: reference.kind, id: reference.id, token: String(reference.token || ""), ...context });
  }
  return resolved;
}
