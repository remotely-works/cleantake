import { readFile } from "node:fs/promises";
import { parseHTML } from "linkedom";
import { stampHfIdsInPlace, walkCompositionDescendants } from "@hyperframes/parsers/hf-ids";
import { scanHtmlOpeningTags, decodeAuthoredAttribute } from "@hyperframes/parsers/html-attribute-spans";
import { shiftPositionsInScript } from "@hyperframes/parsers/gsap-writer-acorn";
import { readMediaOffsetSeconds, readPlaybackRate } from "@hyperframes/parsers/media-duration";
import { acquire, release, atomic, checkpoint, sourceFiles, safeFile, uid, now, meta } from "./storage.mjs";
import { refresh } from "./preview.mjs";
import { canPlaceInLayer, getLayerType, layerLabels } from "./layer-types.mjs";

function failure(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export async function editTimeline(project, input) {
  const { start, duration, track } = input;
  if (input.operation && !["move", "trim"].includes(input.operation)) throw failure("Unknown timeline operation.");
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(duration) || duration < 1 / 30 - 0.000001 || !Number.isInteger(track) || track < 0)
    throw failure("Use a valid start, duration and layer.");
  const run = { id: uid(), status: "working", kind: "timeline", at: now(), pid: process.pid };
  await acquire(project, run);
  let previous;
  let changedFile;
  try {
    const preview = await refresh(project);
    if (preview.error || preview.revision !== input.revision)
      throw failure("The project changed. Try the timeline edit again.", 409);
    const element = preview.elements?.find((item) => item.id === input.id);
    if (!element) throw failure("This clip is no longer in the project.", 409);
    if (!preview.elements.some((item) => item.track === track && getLayerType(item) === getLayerType(element)))
      throw failure("Ask Clippy to create a new layer. Describe what it should contain and when it should appear.");
    if (!canPlaceInLayer(preview.elements, element, track, input.layerType))
      throw failure(`Cannot move ${layerLabels[getLayerType(element)].toLowerCase()} into a different layer type.`);
    const scene = preview.scenes.find((item) => item.id === element.sceneId);
    const lower = scene?.start || 0;
    const upper = scene ? Math.min(preview.duration, scene.start + scene.duration) : preview.duration;
    if (start < lower - 0.0001 || start + duration > upper + 0.0001)
      throw failure("Keep the clip within its scene.");
    const matches = [];
    for (const relative of await sourceFiles(project.directory)) {
      if (!relative.endsWith(".html")) continue;
      const file = await safeFile(project.directory, relative);
      const original = await readFile(file, "utf8");
      const html = stampHfIdsInPlace(original);
      const { document } = parseHTML(/^\s*(?:<!doctype|<html)/i.test(html) ? html : `<html><head></head><body>${html}</body></html>`);
      walkCompositionDescendants(document, (node) => {
        const sameId = node.getAttribute("data-hf-id") === element.id;
        const sameSource = element.sourceId && node.id === element.sourceId;
        if (!sameId && !sameSource) return;
        if (node.hasAttribute("data-composition-id")) return;
        const composition = node.closest("[data-composition-id]")?.getAttribute("data-composition-id");
        if (composition && composition !== element.sceneId) return;
        matches.push({ file, original, html, node });
      });
    }
    if (matches.length !== 1) throw failure("This clip cannot be edited directly. Select it and ask Clippy to change its timing.");
    const { file, original, html, node } = matches[0];
    if (node.hasAttribute("data-link")) throw failure("This clip is linked. Ask Clippy to edit the linked clips together.");
    const document = node.ownerDocument;
    const authoredStart = node.getAttribute("data-start");
    if (authoredStart !== null && (!authoredStart.trim() || !Number.isFinite(Number(authoredStart))))
      throw failure("This clip uses relative timing. Ask Clippy to adjust it.");
    const localStart = start - element.start + Number(authoredStart || 0);
    if (localStart < -0.0001) throw failure("Keep the clip within its parent.");
    const tags = scanHtmlOpeningTags(html);
    const tag = tags.find((item) => item.attributes.some((attr) => attr.name.toLowerCase() === "data-hf-id" && attr.kind === "value" && decodeAuthoredAttribute(attr.value) === node.getAttribute("data-hf-id")));
    if (!tag) throw failure("Cannot locate the clip in its source.");
    const attributes = { "data-start": Math.max(0, localStart), "data-duration": duration, "data-track-index": track };
    if (node.hasAttribute("data-end")) attributes["data-end"] = Math.max(0, localStart) + duration;
    if (input.operation === "trim" && ["audio", "video"].includes(element.tag)) {
      if (node.hasAttribute("data-automation")) throw failure("Ask Clippy to trim media with automated playback speed.");
      const offset = readMediaOffsetSeconds((key) => node.getAttribute(key)) + (start - element.start) * readPlaybackRate((key) => node.getAttribute(key));
      if (offset < -0.0001) throw failure("The clip cannot extend before its source begins.");
      attributes["data-playback-start"] = Math.max(0, offset);
    }
    const edits = [];
    let additions = "";
    for (const [name, value] of Object.entries(attributes)) {
      const attr = tag.attributes.find((item) => item.name.toLowerCase() === name);
      const text = `${name}="${Number(value.toFixed(6))}"`;
      if (attr) edits.push({ start: attr.start, end: attr.end, text });
      else additions += " " + text;
    }
    if (input.operation !== "trim" && start !== element.start) {
      for (const script of tags.filter((item) => item.name === "script" && item.rawTextEnd !== null)) {
        const source = html.slice(script.end, script.rawTextEnd);
        const updated = shiftPositionsInScript(source, `[data-hf-id="${node.getAttribute("data-hf-id")}"]`, start - element.start, document);
        if (updated !== source) edits.push({ start: script.end, end: script.rawTextEnd, text: updated });
      }
    }
    if (additions) edits.push({ start: tag.bodyEnd, end: tag.bodyEnd, text: additions });
    let result = html;
    for (const edit of edits.sort((a, b) => b.start - a.start))
      result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
    run.checkpointId = (await checkpoint(project, "Before timeline edit", run.id)).id;
    await atomic(meta(project, "run.json"), run);
    previous = original;
    changedFile = file;
    await atomic(file, result);
    const updated = await refresh(project);
    if (updated.error) throw failure(updated.error);
    const saved = await checkpoint(project, `Adjusted ${element.name}`, run.id);
    await release(project, { ...run, status: "completed", endedAt: now() });
    return saved;
  } catch (error) {
    if (changedFile) {
      await atomic(changedFile, previous);
      await refresh(project);
    }
    await release(project, { ...run, status: "failed", error: error.message, endedAt: now() });
    throw error;
  }
}
