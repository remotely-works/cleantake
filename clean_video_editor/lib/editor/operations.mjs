import { parseGsapScriptAcorn } from "@hyperframes/parsers/gsap-parser-acorn";
import postcss from "postcss";
import { readFile } from "node:fs/promises";
import { parseHTML } from "linkedom";
import { stampHfIdsInPlace, walkCompositionDescendants } from "@hyperframes/parsers/hf-ids";
import { scanHtmlOpeningTags } from "@hyperframes/parsers/html-attribute-spans";
import { atomic, meta, safeFile, sourceFiles } from "./storage.mjs";
import { refresh, checkpointPreview } from "./preview.mjs";
import { mutateTimeline } from "./timeline.mjs";

export class OperationError extends Error {
  constructor(code, message, details = {}) { super(message); this.code = code; this.details = details; this.status = code === "STALE_REVISION" ? 409 : 400; }
}
export const blockedCodes = new Set(["INVALID_ARGUMENT", "STALE_REVISION", "TARGET_MISSING", "TARGET_AMBIGUOUS", "PROTECTED_CHOICE", "READ_ONLY", "CANCELLED"]);
export const captionStyles = {
  clean: { "font-weight": "400", background: "transparent", padding: "0", "border-radius": "0", "text-shadow": "0 2px 6px #000b" },
  boxed: { "font-weight": "400", background: "#111c", padding: ".15em .4em", "border-radius": ".18em", "text-shadow": "none" },
  bold: { background: "transparent", padding: "0", "border-radius": "0", "text-shadow": "-1px -1px 0 #000,1px 1px 0 #000", "font-weight": "700" },
};
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const fail = (code, message, details) => { throw new OperationError(code, message, details); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const number = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
export function validateOperation(input) {
  const types = ["subtitles.visibility", "subtitles.style", "text.replace", "audio.set", "clip.move", "clip.trim"];
  if (!input || !types.includes(input.type)) fail("INVALID_ARGUMENT", "Unknown deterministic operation");
  if (input.revision !== undefined && (typeof input.revision !== "string" || !input.revision)) fail("INVALID_ARGUMENT", "Supply the source revision");
  if (["text.replace", "audio.set", "clip.move", "clip.trim"].includes(input.type) && (typeof input.targetId !== "string" || !input.targetId)) fail("INVALID_ARGUMENT", "Select one exact target");
  if (input.type === "text.replace" && (typeof input.expectedText !== "string" || typeof input.text !== "string" || input.text.length > 8000)) fail("INVALID_ARGUMENT", "Supply the existing text and replacement text");
  if (input.type === "subtitles.visibility" && typeof input.enabled !== "boolean") fail("INVALID_ARGUMENT", "Supply enabled as true or false");
  if (input.type === "subtitles.style" && !Object.hasOwn(captionStyles, input.style)) fail("INVALID_ARGUMENT", "Choose clean, boxed, or bold subtitles");
  if (input.targetIds !== undefined && (!Array.isArray(input.targetIds) || !input.targetIds.length || input.targetIds.some((id) => typeof id !== "string"))) fail("INVALID_ARGUMENT", "Select exact caption track IDs");
  if (input.type === "audio.set") {
    const fields = ["volume", "fadeIn", "fadeOut"].filter((key) => input[key] !== undefined);
    if (!fields.length || fields.some((key) => !number(input[key], 0, key === "volume" ? 3.98 : 3600))) fail("INVALID_ARGUMENT", "Supply a volume from 0 to 3.98 or non-negative fade durations");
  }
  if (input.type.startsWith("clip.") && (!number(input.start, 0, 86400) || !number(input.duration, 1 / 30 - 0.000001, 86400) || !Number.isInteger(input.track) || input.track < 0)) fail("INVALID_ARGUMENT", "Supply a valid clip start, duration, and track");
}
export function operationText(input) {
  if (input.type === "text.replace") return `Replace text with ${JSON.stringify(input.text)}`;
  if (input.type === "audio.set") return `Set audio ${["volume", "fadeIn", "fadeOut"].filter((key) => input[key] !== undefined).map((key) => `${key}=${input[key]}`).join(", ")}`;
  if (input.type === "subtitles.visibility") return `/subtitles ${input.enabled ? "show" : "hide"}`;
  if (input.type === "subtitles.style") return `/subtitles ${input.style}`;
  return `${input.type === "clip.trim" ? "Trim" : "Move"} clip to ${input.start}s for ${input.duration}s`;
}
async function documentSource(project, relative) {
  const file = await safeFile(project.directory, relative);
  const text = await readFile(file, "utf8");
  const { document } = parseHTML(/^\s*(?:<!doctype|<html)/i.test(text) ? text : `<html><body>${text}</body></html>`);
  const tags = scanHtmlOpeningTags(text);
  const nodes = [];
  walkCompositionDescendants(document, (node) => { if (!["HTML", "HEAD", "BODY"].includes(node.tagName)) nodes.push(node); });
  const shadow = parseHTML(/^\s*(?:<!doctype|<html)/i.test(text) ? stampHfIdsInPlace(text) : `<html><body>${stampHfIdsInPlace(text)}</body></html>`).document;
  const stampedNodes = [];
  walkCompositionDescendants(shadow, (node) => { if (!["HTML", "HEAD", "BODY"].includes(node.tagName)) stampedNodes.push(node); });
  const identities = new Map(nodes.map((node, index) => [node, stampedNodes[index]?.getAttribute("data-hf-id")]));
  const spans = new Map();
  for (const name of new Set(tags.map((tag) => tag.name.toLowerCase()))) {
    if (["html", "head", "body"].includes(name)) continue;
    const matches = nodes.filter((node) => node.tagName.toLowerCase() === name);
    const openings = tags.filter((tag) => tag.name.toLowerCase() === name);
    if (matches.length !== openings.length) continue;
    matches.forEach((node, index) => spans.set(node, openings[index]));
  }
  return { file, relative, text, document, nodes, spans, identities, stabilized: new Set(), edits: [] };
}
function attribute(source, node, name, value) {
  const tag = source.spans.get(node);
  if (!tag) fail("UNSUPPORTED_STRUCTURE", "Cannot map this node unambiguously to source", { file: source.relative });
  if (name !== "data-hf-id" && !node.hasAttribute("data-hf-id") && !source.stabilized.has(node) && source.identities.get(node)) {
    source.stabilized.add(node);
    source.edits.push({ start: tag.bodyEnd, end: tag.bodyEnd, text: ` data-hf-id="${escape(source.identities.get(node))}"` });
  }
  const previous = tag.attributes.find((attr) => attr.name === name);
  if (value === null) { if (previous) source.edits.push({ start: previous.start, end: previous.end, text: "" }); return; }
  const text = `${name}="${escape(value)}"`;
  source.edits.push(previous ? { start: previous.start, end: previous.end, text } : { start: tag.bodyEnd, end: tag.bodyEnd, text: " " + text });
}
function targetNode(source, target) {
  const matches = source.nodes.filter((node) => target.sourceId ? node.id === target.sourceId : node.getAttribute("data-hf-id") === (target.hfId ?? target.id));
  if (!matches.length) fail("TARGET_MISSING", "The selected source target no longer exists", { targetId: target.id });
  if (matches.length !== 1) fail("TARGET_AMBIGUOUS", "The target is not unique in its source", { targetId: target.id });
  return matches[0];
}
function volumeAutomation(node) {
  if (!node.hasAttribute("data-automation")) return false;
  let automation;
  try { automation = JSON.parse(node.getAttribute("data-automation")); }
  catch { fail("UNSUPPORTED_STRUCTURE", "Cannot parse audio automation"); }
  if (!Array.isArray(automation.lanes)) fail("UNSUPPORTED_STRUCTURE", "Unknown audio automation format");
  return automation.lanes.some((lane) => lane.target === "volume");
}
function plainTextTarget(source, node) {
  return /^(H[1-6]|P|SPAN|LABEL)$/.test(node.tagName) && !node.children.length && !node.hasAttribute("data-var-text") && !source.nodes.some((item) => item.tagName === "SCRIPT" && /\b(?:textContent|innerHTML|innerText)\b/.test(item.textContent));
}
const stateOf = (preview) => ({ duration: preview.duration, width: preview.width, height: preview.height,
  elements: (preview.elements || []).map(({ id, start, duration, track, source, mediaStart, playbackRate, text }) => ({ id, start, duration, track, source, mediaStart, playbackRate, text })) });
function preserve(before, after, input) {
  const expected = stateOf(before), actual = stateOf(after);
  if (input.type === "text.replace") for (const list of [expected.elements, actual.elements]) { const target = list.find((item) => item.id === input.targetId); if (target) delete target.text; }
  if (input.type.startsWith("clip.")) for (const list of [expected.elements, actual.elements]) {
    const target = list.find((item) => item.id === input.targetId);
    if (target) { delete target.start; delete target.duration; delete target.track; if (input.type === "clip.trim") delete target.mediaStart; }
  }
  if (!same(expected, actual)) fail("POSTCONDITION_FAILED", "The operation changed unrelated content or timing", { expected, actual });
}
export async function prepareOperation(project, input) {
  validateOperation(input);
  const before = await refresh(project);
  if (before.error) fail("UNSUPPORTED_STRUCTURE", "Repair the current source before applying this operation", { error: before.error });
  if (input.revision && input.revision !== before.revision) fail("STALE_REVISION", "The project changed. Resolve the target again", { expected: input.revision, actual: before.revision });
  const sources = new Map();
  const read = async (relative) => { if (!sources.has(relative)) sources.set(relative, await documentSource(project, relative)); return sources.get(relative); };
  let target, node, selected = [];
  if (input.targetId) {
    const matches = before.elements.filter((item) => item.id === input.targetId);
    if (matches.length > 1) fail("TARGET_AMBIGUOUS", "The selected target is used more than once", { targetId: input.targetId });
    target = matches[0];
    if (!target) fail("TARGET_MISSING", "The selected target no longer exists", { targetId: input.targetId });
    if (!target.sourceLocation?.file) fail("UNSUPPORTED_STRUCTURE", "The target has no unique authored source location");
    if (!input.type.startsWith("clip.")) node = targetNode(await read(target.sourceLocation.file), target);
  }
  if (input.type.startsWith("subtitles.")) {
    const tracks = before.subtitles || [];
    selected = input.targetIds ? tracks.filter((track) => input.targetIds.includes(track.id)) : tracks;
    if (!selected.length || input.targetIds && selected.length !== new Set(input.targetIds).size) fail("TARGET_MISSING", "The selected caption tracks no longer exist");
    for (const relative of await sourceFiles(project.directory)) {
      if (!relative.endsWith(".html")) continue;
      const source = await read(relative);
      for (const host of source.nodes.filter((item) => item.getAttribute("data-track-kind") === "captions" && !item.parentElement?.closest('[data-track-kind="captions"]'))) {
        if (input.targetIds && !selected.some((track) => [track.id, track.sourceId, track.compositionId].some((id) => id && [host.id, host.getAttribute("data-hf-id"), host.getAttribute("data-composition-id")].includes(id)))) continue;
        if (input.type === "subtitles.visibility") { attribute(source, host, "data-hidden", input.enabled ? null : ""); continue; }
        const candidates = [host, ...host.querySelectorAll("p,[data-start]")].filter((item) => item !== host && item.textContent.trim() && !["SCRIPT", "STYLE"].includes(item.tagName));
        const cues = candidates.filter((item) => !candidates.some((other) => other !== item && other.contains(item)));
        if (!cues.length) fail("UNSUPPORTED_STRUCTURE", "No bounded caption cues were found", { file: relative });
        const script = source.nodes.filter((item) => item.tagName === "SCRIPT").map((item) => item.textContent).join("\n");
        const owned = new Set(["color", "background", "backgroundColor", "padding", "borderRadius", "textShadow", "fontWeight"]);
        for (const animation of parseGsapScriptAcorn(script).animations) {
          if (!Object.keys(animation.properties || {}).some((key) => owned.has(key))) continue;
          let targets;
          try { targets = [...source.document.querySelectorAll(animation.targetSelector)]; }
          catch { fail("UNSUPPORTED_STRUCTURE", "Caption style animation has an unresolved target", { file: relative }); }
          if (!targets.length || targets.some((target) => cues.some((cue) => target === cue || target.contains(cue)))) fail("UNSUPPORTED_STRUCTURE", "Caption appearance is animated; inspect it before applying a preset", { file: relative, selector: animation.targetSelector });
        }
        attribute(source, host, "data-clean-video-subtitle-style", input.style);
        for (const cue of cues) {
          attribute(source, cue, "data-clean-caption-style", input.style);
          const rule = postcss.parse(`a{${cue.getAttribute("style") || ""}}`).first;
          for (const [prop, value] of Object.entries({ color: "#fff", ...captionStyles[input.style] })) {
            rule.walkDecls(prop, (decl) => decl.remove());
            rule.append({ prop, value, important: true });
          }
          attribute(source, cue, "style", rule.nodes.map((decl) => decl.toString()).join(";"));
        }
      }
    }
  } else if (input.type === "text.replace") {
    if (!plainTextTarget(await read(target.sourceLocation.file), node)) fail("UNSUPPORTED_STRUCTURE", "Exact replacement requires static plain text; inspect structured or script-driven content first");
    if (node.textContent !== input.expectedText) fail("STALE_REVISION", "The target text changed", { actual: node.textContent, expected: input.expectedText });
    const source = await read(target.sourceLocation.file), tag = source.spans.get(node);
    const end = source.text.toLowerCase().indexOf(`</${node.tagName.toLowerCase()}`, tag?.end);
    if (!tag || end < tag.end) fail("UNSUPPORTED_STRUCTURE", "Cannot locate the text boundary");
    attribute(source, node, "data-hf-id", target.hfId ?? target.id);
    source.edits.push({ start: tag.end, end, text: escape(input.text) });
  } else if (input.type === "audio.set") {
    if (node.tagName !== "AUDIO") fail("INVALID_ARGUMENT", "Select an audio clip");
    if (volumeAutomation(node)) fail("UNSUPPORTED_STRUCTURE", "Audio automation already controls this clip", { targetId: target.id });
    if ((input.fadeIn ?? Number(node.getAttribute("data-fade-in") || 0)) + (input.fadeOut ?? Number(node.getAttribute("data-fade-out") || 0)) > target.duration) fail("INVALID_ARGUMENT", "The fades exceed the clip duration");
    const source = await read(target.sourceLocation.file);
    for (const [key, attributeName] of [["volume", "data-volume"], ["fadeIn", "data-fade-in"], ["fadeOut", "data-fade-out"]]) if (input[key] !== undefined) attribute(source, node, attributeName, input[key]);
  }
  return { revision: before.revision, files: [...sources.keys()], async apply() {
    if (input.type.startsWith("clip.")) return mutateTimeline(project, { ...input, id: input.targetId, operation: input.type === "clip.trim" ? "trim" : "move", revision: before.revision });
    for (const source of sources.values()) {
      let text = source.text;
      for (const edit of source.edits.sort((a, b) => b.start - a.start)) text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
      if (text !== source.text) await atomic(source.file, text);
    }
  }, async verify() {
    const after = await refresh(project);
    if (after.error) fail("VALIDATION_FAILED", "The changed composition is invalid", { error: after.error });
    preserve(before, after, input);
    await verifyOperation(project, input, after);
    return { revision: after.revision, targetId: input.targetId, targetIds: selected.map((track) => track.id) };
  } };
}
export async function verifyOperation(project, input, preview = null) {
  preview ||= await refresh(project);
  if (preview.error) fail("VALIDATION_FAILED", "The changed composition is invalid", { error: preview.error });
  if (input.type === "subtitles.visibility" || input.type === "subtitles.style") {
    const tracks = (preview.subtitles || []).filter((track) => !input.targetIds || input.targetIds.includes(track.id));
    if (!tracks.length || tracks.some((track) => input.type === "subtitles.visibility" ? track.enabled !== input.enabled : track.style !== input.style)) fail("POSTCONDITION_FAILED", "The requested caption change was not applied");
    if (input.type === "subtitles.style") {
      const { document } = parseHTML(await readFile(meta(project, "preview.html"), "utf8"));
      const roots = [...document.querySelectorAll('[data-track-kind="captions"]')].filter((node) => tracks.some((track) => [node.id, node.getAttribute("data-hf-id"), node.getAttribute("data-composition-id")].includes(track.id)));
      if (roots.length !== tracks.length) fail("POSTCONDITION_FAILED", "Caption targets changed");
      for (const root of roots) {
        const cues = [...root.querySelectorAll(`[data-clean-caption-style="${input.style}"]`)];
        if (!cues.length) fail("POSTCONDITION_FAILED", "Caption preset has no styled cues");
        for (const cue of cues) {
          const rule = postcss.parse(`a{${cue.getAttribute("style") || ""}}`).first;
          for (const [prop, value] of Object.entries({ color: "#fff", ...captionStyles[input.style] })) {
            const applied = rule.nodes.filter((decl) => decl.prop === prop).at(-1);
            if (!applied?.important || applied.value !== value) fail("POSTCONDITION_FAILED", "Caption preset properties were not applied", { prop });
          }
        }
      }
    }
  } else {
    const target = preview.elements.find((item) => item.id === input.targetId);
    if (!target) fail("POSTCONDITION_FAILED", "The edited target disappeared");
    if (input.type === "text.replace") {
      const source = await documentSource(project, target.sourceLocation.file);
      if (targetNode(source, target).textContent !== input.text) fail("POSTCONDITION_FAILED", "The requested replacement text was not applied");
    }
    if (input.type === "audio.set") {
      const source = await documentSource(project, target.sourceLocation.file), node = targetNode(source, target);
      if (volumeAutomation(node)) fail("POSTCONDITION_FAILED", "Audio automation overrides the requested fixed values");
      for (const [key, attr] of [["volume", "data-volume"], ["fadeIn", "data-fade-in"], ["fadeOut", "data-fade-out"]]) if (input[key] !== undefined && Number(node.getAttribute(attr)) !== input[key]) fail("POSTCONDITION_FAILED", "The requested audio value was not applied", { key });
    }
    if (input.type.startsWith("clip.") && ["start", "duration", "track"].some((key) => Math.abs(target[key] - input[key]) > 0.000001)) fail("POSTCONDITION_FAILED", "The requested clip timing was not applied");
  }
}

export async function verifyRecovery(project, recovery) {
  const before = (await checkpointPreview(project, recovery.baseline)).info;
  const after = await refresh(project);
  await verifyOperation(project, recovery.operation, after);
  preserve(before, after, recovery.operation);
}

export async function inspectOperations(project) {
  const preview = await refresh(project);
  const sources = new Map();
  const targets = [];
  for (const target of preview.elements || []) {
    const detail = { id: target.id, name: target.name, tag: target.tag, start: target.start, duration: target.duration, track: target.track, text: target.text, source: target.sourceLocation, canReplaceText: false };
    if (target.sourceLocation?.file) {
      try {
        if (!sources.has(target.sourceLocation.file)) sources.set(target.sourceLocation.file, await documentSource(project, target.sourceLocation.file));
        const node = targetNode(sources.get(target.sourceLocation.file), target);
        detail.canReplaceText = plainTextTarget(sources.get(target.sourceLocation.file), node);
        if (detail.canReplaceText) detail.expectedText = node.textContent;
        if (node.tagName === "AUDIO") detail.audio = { volume: Number(node.getAttribute("data-volume") ?? 1), fadeIn: Number(node.getAttribute("data-fade-in") ?? 0), fadeOut: Number(node.getAttribute("data-fade-out") ?? 0), automated: node.hasAttribute("data-automation") };
      } catch (error) { detail.unsupported = error.message; }
    }
    targets.push(detail);
  }
  return { revision: preview.revision, duration: preview.duration, error: preview.error, subtitles: preview.subtitles, targets };
}
