import postcss from "postcss";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseHTML } from "linkedom";
import { atomic, json, safeFile } from "./storage.mjs";
import { refresh, checkpointPreview } from "./preview.mjs";
import { mutateTimeline } from "./timeline.mjs";

export class OperationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
    this.status = code === "STALE_REVISION" ? 409 : 400;
  }
}

export const blockedCodes = new Set([
  "INVALID_ARGUMENT",
  "STALE_REVISION",
  "TARGET_MISSING",
  "TARGET_AMBIGUOUS",
  "PROTECTED_CHOICE",
  "READ_ONLY",
  "CANCELLED",
]);

export const captionStyles = {
  clean: {
    "font-weight": "500",
    background: "rgba(20, 21, 31, 0.88)",
    padding: "12px 24px",
    "border-radius": "999px",
    "text-shadow": "none",
  },
  boxed: {
    "font-weight": "500",
    background: "#111111dd",
    padding: "10px 20px",
    "border-radius": "10px",
    "text-shadow": "none",
  },
  bold: {
    background: "transparent",
    padding: "0",
    "border-radius": "0",
    "text-shadow": "-2px -2px 0 #000, 2px 2px 0 #000, 0 4px 12px #000",
    "font-weight": "700",
  },
};

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const fail = (code, message, details) => { throw new OperationError(code, message, details); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const number = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

export function validateOperation(input) {
  const types = ["subtitles.visibility", "subtitles.style", "text.replace", "audio.set", "clip.move", "clip.trim"];
  if (!input || !types.includes(input.type)) fail("INVALID_ARGUMENT", "Unknown deterministic operation");
  if (input.revision !== undefined && (typeof input.revision !== "string" || !input.revision)) fail("INVALID_ARGUMENT", "Supply the source revision");
  if (["text.replace", "audio.set", "clip.move", "clip.trim"].includes(input.type) && (typeof input.targetId !== "string" || !input.targetId))
    fail("INVALID_ARGUMENT", "Select one exact target");
  if (input.type === "text.replace" && (typeof input.expectedText !== "string" || typeof input.text !== "string" || input.text.length > 8000))
    fail("INVALID_ARGUMENT", "Supply the existing text and replacement text");
  if (input.type === "subtitles.visibility" && typeof input.enabled !== "boolean")
    fail("INVALID_ARGUMENT", "Supply enabled as true or false");
  if (input.type === "subtitles.style" && !Object.hasOwn(captionStyles, input.style))
    fail("INVALID_ARGUMENT", "Choose clean, boxed, or bold subtitles");
  if (input.targetIds !== undefined && (!Array.isArray(input.targetIds) || !input.targetIds.length || input.targetIds.some((id) => typeof id !== "string")))
    fail("INVALID_ARGUMENT", "Select exact caption track IDs");
  if (input.type === "audio.set") {
    const fields = ["volume", "fadeIn", "fadeOut"].filter((key) => input[key] !== undefined);
    if (!fields.length || fields.some((key) => !number(input[key], 0, key === "volume" ? 3.98 : 3600)))
      fail("INVALID_ARGUMENT", "Supply a volume from 0 to 3.98 or non-negative fade durations");
  }
  if (input.type.startsWith("clip.") && (!number(input.start, 0, 86400) || !number(input.duration, 1 / 30 - 0.000001, 86400) || !Number.isInteger(input.track) || input.track < 0))
    fail("INVALID_ARGUMENT", "Supply a valid clip start, duration, and track");
}

export function operationText(input) {
  if (input.type === "text.replace") return `Replace text with ${JSON.stringify(input.text)}`;
  if (input.type === "audio.set")
    return `Set audio ${["volume", "fadeIn", "fadeOut"].filter((key) => input[key] !== undefined).map((key) => `${key}=${input[key]}`).join(", ")}`;
  if (input.type === "subtitles.visibility") return `/subtitles ${input.enabled ? "show" : "hide"}`;
  if (input.type === "subtitles.style") return `/subtitles ${input.style}`;
  return `${input.type === "clip.trim" ? "Trim" : "Move"} clip to ${input.start}s for ${input.duration}s`;
}

function findSceneNode(document, target) {
  const selector = target.sourceLocation?.selector;
  if (!selector) return null;
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

function plainTextTarget(node) {
  return Boolean(node && /^(H[1-6]|P|SPAN|LABEL)$/.test(node.tagName) && !node.children.length);
}

function replaceTextInHtml(html, target, expectedText, replacementText) {
  const { document } = parseHTML(html);
  const node = findSceneNode(document, target);
  if (!node) fail("TARGET_MISSING", "The selected text element no longer exists", { targetId: target.id });
  if (!plainTextTarget(node)) fail("UNSUPPORTED_STRUCTURE", "Exact replacement requires static plain text");
  if (node.textContent !== expectedText)
    fail("STALE_REVISION", "The target text changed", { actual: node.textContent, expected: expectedText });
  const tag = node.tagName.toLowerCase();
  const idPart = node.id ? `id=["']${node.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']` : null;
  const escapedExpected = expectedText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = idPart
    ? new RegExp(`(<${tag}\\b[^>]*\\b${idPart}[^>]*>)${escapedExpected}(</${tag}>)`, "s")
    : new RegExp(`(<${tag}\\b[^>]*>)${escapedExpected}(</${tag}>)`, "s");
  if (!pattern.test(html)) {
    node.textContent = replacementText;
    return document.toString();
  }
  return html.replace(pattern, `$1${escapeHtml(replacementText)}$2`);
}

function applyCaptionCss(cssText, styleName) {
  const root = postcss.parse(cssText || "");
  let rule = null;
  root.walkRules(".nf-caption", (r) => { rule = r; });
  if (!rule) {
    rule = postcss.rule({ selector: ".nf-caption" });
    root.append(rule);
  }
  const decls = { color: "#ffffff", ...captionStyles[styleName] };
  for (const [prop, value] of Object.entries(decls)) {
    rule.walkDecls(prop, (d) => d.remove());
    rule.append({ prop, value });
  }
  return root.toString();
}

const stateOf = (preview) => ({
  width: preview.width,
  height: preview.height,
  elements: (preview.elements || []).map(({ id, start, duration, track, source, mediaStart, text }) => ({
    id, start, duration, track, source, mediaStart, text,
  })),
});

function preserve(before, after, input) {
  const expected = stateOf(before), actual = stateOf(after);
  if (input.type === "text.replace") {
    for (const list of [expected.elements, actual.elements]) {
      const target = list.find((item) => item.id === input.targetId);
      if (target) delete target.text;
    }
  }
  if (input.type.startsWith("clip.")) {
    return;
  }
  if (!same(expected, actual))
    fail("POSTCONDITION_FAILED", "The operation changed unrelated content or timing", { expected, actual });
}

export async function prepareOperation(project, input) {
  validateOperation(input);
  const before = await refresh(project);
  if (before.error) fail("UNSUPPORTED_STRUCTURE", "Repair the current source before applying this operation", { error: before.error });
  if (input.revision && input.revision !== before.revision)
    fail("STALE_REVISION", "The project changed. Resolve the target again", { expected: input.revision, actual: before.revision });

  let target = null;
  let selected = [];
  const pendingWrites = new Map();

  if (input.targetId) {
    const matches = (before.elements || []).filter((item) => item.id === input.targetId);
    if (matches.length > 1) fail("TARGET_AMBIGUOUS", "The selected target is used more than once", { targetId: input.targetId });
    target = matches[0] || (before.scenes || []).find((s) => s.id === input.targetId || `scene:${s.id}` === input.targetId);
    if (!target) fail("TARGET_MISSING", "The selected target no longer exists", { targetId: input.targetId });
  }

  if (input.type.startsWith("subtitles.")) {
    const tracks = before.subtitles || [];
    selected = input.targetIds ? tracks.filter((track) => input.targetIds.includes(track.id)) : tracks;
    if (!selected.length || (input.targetIds && selected.length !== new Set(input.targetIds).size))
      fail("TARGET_MISSING", "The selected caption tracks no longer exist");
    const cuesPath = path.join(project.directory, "edit/speech-cues.json");
    const cues = (await json(cuesPath)) || { captions: true, cutaways: [] };
    if (input.type === "subtitles.visibility") {
      cues.captions = input.enabled;
    } else if (input.type === "subtitles.style") {
      cues.style = input.style;
      const cssPath = path.join(project.directory, "page/styles.css");
      const existingCss = await readFile(cssPath, "utf8").catch(() => "");
      pendingWrites.set(cssPath, applyCaptionCss(existingCss, input.style));
    }
    pendingWrites.set(cuesPath, JSON.stringify(cues, null, 2) + "\n");
  } else if (input.type === "text.replace") {
    if (!target.sourceLocation?.file?.endsWith(".html"))
      fail("UNSUPPORTED_STRUCTURE", "Text replacement targets a scene HTML file");
    const file = await safeFile(project.directory, target.sourceLocation.file);
    const html = await readFile(file, "utf8");
    const updated = replaceTextInHtml(html, target, input.expectedText, input.text);
    pendingWrites.set(file, updated);
  } else if (input.type === "audio.set") {
    if (target.tag !== "audio" || !Number.isInteger(target.audioIndex))
      fail("INVALID_ARGUMENT", "Select an audio clip");
    const planFile = path.join(project.directory, "edit/shot-plan.json");
    const rawPlan = JSON.parse(await readFile(planFile, "utf8"));
    const clip = rawPlan.audio?.[target.audioIndex];
    if (!clip) fail("TARGET_MISSING", "The audio clip no longer exists in edit/shot-plan.json");
    if (input.volume !== undefined) clip.gain = input.volume;
    pendingWrites.set(planFile, JSON.stringify(rawPlan, null, 2) + "\n");
  }

  return {
    revision: before.revision,
    files: [...pendingWrites.keys()].map((f) => path.relative(project.directory, f)),
    async apply() {
      if (input.type.startsWith("clip.")) {
        return mutateTimeline(project, {
          ...input,
          id: input.targetId,
          operation: input.type === "clip.trim" ? "trim" : "move",
          revision: before.revision,
        });
      }
      for (const [file, content] of pendingWrites.entries()) {
        await atomic(file, content);
      }
    },
    async verify() {
      const after = await refresh(project);
      if (after.error) fail("VALIDATION_FAILED", "The changed film is invalid", { error: after.error });
      preserve(before, after, input);
      await verifyOperation(project, input, after);
      return { revision: after.revision, targetId: input.targetId, targetIds: selected.map((track) => track.id) };
    },
  };
}

export async function verifyOperation(project, input, preview = null) {
  preview ||= await refresh(project);
  if (preview.error) fail("VALIDATION_FAILED", "The changed film is invalid", { error: preview.error });
  if (input.type === "subtitles.visibility" || input.type === "subtitles.style") {
    const tracks = (preview.subtitles || []).filter((track) => !input.targetIds || input.targetIds.includes(track.id));
    if (!tracks.length || tracks.some((track) => (input.type === "subtitles.visibility" ? track.enabled !== input.enabled : track.style !== input.style)))
      fail("POSTCONDITION_FAILED", "The requested caption change was not applied");
    return;
  }
  const target = (preview.elements || []).find((item) => item.id === input.targetId) ||
    (preview.scenes || []).find((s) => s.id === input.targetId || `scene:${s.id}` === input.targetId);
  if (!target) fail("POSTCONDITION_FAILED", "The edited target disappeared");
  if (input.type === "text.replace" && target.text !== input.text)
    fail("POSTCONDITION_FAILED", "The requested replacement text was not applied");
  if (input.type === "audio.set" && input.volume !== undefined && Math.abs((target.volume ?? 1) - input.volume) > 0.0001)
    fail("POSTCONDITION_FAILED", "The requested audio gain was not applied");
}

export async function verifyRecovery(project, recovery) {
  const before = (await checkpointPreview(project, recovery.baseline)).info;
  const after = await refresh(project);
  await verifyOperation(project, recovery.operation, after);
  preserve(before, after, recovery.operation);
}

export async function inspectOperations(project) {
  const preview = await refresh(project);
  const targets = [];
  for (const target of preview.elements || []) {
    const detail = {
      id: target.id,
      name: target.name,
      tag: target.tag,
      start: target.start,
      duration: target.duration,
      track: target.track,
      text: target.text,
      source: target.sourceLocation,
      canReplaceText: false,
    };
    if (target.sourceLocation?.file?.endsWith(".html")) {
      try {
        const html = await readFile(await safeFile(project.directory, target.sourceLocation.file), "utf8");
        const { document } = parseHTML(html);
        const node = findSceneNode(document, target);
        detail.canReplaceText = plainTextTarget(node);
        if (detail.canReplaceText) detail.expectedText = node.textContent;
      } catch (error) {
        detail.unsupported = error.message;
      }
    }
    if (target.tag === "audio") {
      detail.audio = { volume: target.volume ?? 1, fadeIn: 0, fadeOut: 0, automated: false };
    }
    targets.push(detail);
  }
  return { revision: preview.revision, duration: preview.duration, error: preview.error, subtitles: preview.subtitles, targets };
}
