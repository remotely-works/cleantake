import { transcriptQuotes } from "./transcripts.mjs";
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
    if (reference.kind === "agent") {
      if (reference.id !== "clippy") throw new Error("Unknown agent. Tag @clippy to edit this video.");
      context = { label: "Clippy", agent: { id: "clippy", name: "Clippy" } };
    } else if (reference.kind === "asset") {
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
    } else if (reference.kind === "transcript") {
      const quote = (await transcriptQuotes(project, preview)).find((item) => item.id === reference.id);
      if (!quote) throw new Error("The transcript quote changed. Select it again with @.");
      context = { label: quote.text, quote, revision: preview.revision };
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

export async function resolveViewContext(project, input) {
  if (!input) return null;
  const preview = await refresh(project);
  if (input.revision !== preview.revision) throw new Error("The preview changed. Review the current context and send again.");
  if (!Number.isFinite(input.time) || input.time < 0 || input.time > preview.duration) throw new Error("Invalid context time");
  const elements = (input.elements || []).map((visible) => {
    const element = preview.elements.find((item) => item.id === visible.id);
    if (!element) throw new Error("A visible element changed. Review the current context and send again.");
    return { ...element, audio: element.tag === "audio", text: String(visible.text || element.text || "").slice(0, 1000), box: visible.box || null };
  });
  const scene = preview.scenes.find((item) => item.id === input.sceneId);
  return { revision: preview.revision, time: input.time, scene: scene || null, sceneId: scene?.id, elements };
}
