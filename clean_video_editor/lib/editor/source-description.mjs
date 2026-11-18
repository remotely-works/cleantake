import { parseHTML } from "linkedom";
import { readClipTiming } from "@hyperframes/parsers/composition-contract";
import { readMediaOffsetSeconds, readPlaybackRate } from "@hyperframes/parsers/media-duration";
import { stampHfIdsInPlace, walkCompositionDescendants } from "@hyperframes/parsers/hf-ids";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { captionQuotes } from "./transcripts.mjs";
import { getLayerType } from "./layer-types.mjs";
import { sourceFiles } from "./storage.mjs";

function number(node, key, fallback = 0) {
  const raw = node?.getAttribute(key);
  const value = raw === null || raw === undefined ? NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
}
function clipTime(node, seen = new Set()) {
  if (seen.has(node)) throw new Error("Circular timing reference");
  const timing = readClipTiming(node, { resolveReferenceEnd: (id) => {
    const reference = node.ownerDocument.getElementById(id);
    if (!reference) return null;
    const next = clipTime(reference, new Set([...seen, node]));
    return next.start + next.duration;
  } });
  if (timing.start === null) throw new Error("Unresolved clip timing");
  return { start: timing.start, duration: timing.duration ?? number(node.closest("[data-composition-id]"), "data-duration", 0), track: timing.trackIndex };
}
function absoluteTime(node, root) {
  let value = 0;
  for (let el = node; el && el !== root; el = el.parentElement)
    value += clipTime(el).start;
  return value;
}
export function describeSource(html) {
  const { document } = parseHTML(html);
  const root = document.querySelector("[data-composition-id]");
  if (!root) throw new Error("No composition found");
  const duration = number(root, "data-duration", 30);
  const width = number(root, "data-width", 1920);
  const height = number(root, "data-height", 1080);
  const compositions = [
    ...document.querySelectorAll("[data-composition-id]"),
  ].filter((el) => el !== root);
  const scenes = compositions
    .filter(
      (el) => el.getAttribute("data-track-kind") !== "captions" && (
        !el.parentElement?.closest("[data-composition-id]") ||
        el.parentElement.closest("[data-composition-id]") === root),
    )
    .map((el, i) => ({
      id: el.getAttribute("data-composition-id"),
      name:
        el.getAttribute("data-name") ||
        el.getAttribute("aria-label") ||
        el.getAttribute("data-composition-id") ||
        "Scene " + (i + 1),
      start: absoluteTime(el, root),
      duration: number(el, "data-duration", duration),
      selector:
        '[data-composition-id="' +
        el.getAttribute("data-composition-id") +
        '"]',
    }));
  const nodes = [
    ...document.querySelectorAll(
      "h1,h2,h3,video,audio,img,[data-track-index]",
    ),
  ].filter(
    (el) =>
      el !== root &&
      !el.hasAttribute("data-composition-id") &&
      !["SCRIPT", "STYLE"].includes(el.tagName),
  );
  const hfCounts = new Map();
  for (const el of nodes) {
    const hfId = el.getAttribute("data-hf-id");
    if (hfId) hfCounts.set(hfId, (hfCounts.get(hfId) || 0) + 1);
  }
  const usedIds = new Map();
  const uniqueId = (base) => {
    const count = (usedIds.get(base) || 0) + 1;
    usedIds.set(base, count);
    return count === 1 ? base : base + "~" + count;
  };
  const elements = nodes.map((el, i) => {
      const comp = el.closest("[data-composition-id]");
      const tag = el.tagName.toLowerCase();
      const hfId = el.getAttribute("data-hf-id");
      const scene = comp?.getAttribute("data-composition-id");
      const shared = hfId && hfCounts.get(hfId) > 1 && scene;
      return {
        id: uniqueId(shared ? scene + "/" + hfId : hfId || el.id || "element-" + i),
        hfId,
        name:
          el.getAttribute("data-name") ||
          el.getAttribute("aria-label") ||
          (tag === "audio"
            ? el.getAttribute("data-audio-group") || "Audio"
            : el.textContent?.trim().slice(0, 65)) ||
          el.id ||
          tag,
        tag,
        layerType: getLayerType({ tag, name: el.getAttribute("data-name") || el.id, subtitles: Boolean(el.closest('[data-track-kind="captions"]')) }),
        sourceId: el.id || null,
        sceneId: comp?.getAttribute("data-composition-id"),
        start: absoluteTime(el, root),
        duration: number(
          el,
          "data-duration",
          number(comp, "data-duration", duration),
        ),
        track: clipTime(el).track,
        hidden: Boolean(el.closest("[data-hidden]")),
        source: el.getAttribute("src"),
        mediaStart: readMediaOffsetSeconds((key) => el.getAttribute(key)),
        playbackRate: readPlaybackRate((key) => el.getAttribute(key)),
        text: ["h1", "h2", "h3", "p"].includes(tag)
          ? el.textContent.trim()
          : null,
        selector: hfId
          ? (shared ? '[data-composition-id="' + scene + '"] ' : "") + '[data-hf-id="' + hfId + '"]'
          : el.id
            ? "#" + el.id
            : tag,
      };
    });
  return {
    duration, width, height, elements,
    transcripts: captionQuotes(document, root, scenes, absoluteTime),
    subtitles: [...document.querySelectorAll('[data-track-kind="captions"]')].filter((node) => !node.parentElement?.closest('[data-track-kind="captions"]')).map((node) => ({
      id: node.getAttribute("data-hf-id") || node.id || node.getAttribute("data-composition-id"),
      name: node.getAttribute("data-name") || "Subtitles",
      sourceId: node.id || null,
      compositionId: node.getAttribute("data-composition-id"),
      enabled: !node.hasAttribute("data-hidden"),
      style: node.getAttribute("data-clean-video-subtitle-style") || "custom",
    })),
    scenes: scenes.length ? scenes : [{ id: root.getAttribute("data-composition-id"), name: "Video", start: 0, duration }],
  };
}

export async function sourceDescription(directory, html) {
  const description = describeSource(html);
  const targets = [...description.scenes, ...description.elements];
  for (const file of await sourceFiles(directory)) {
    if (!file.endsWith(".html")) continue;
    const text = await readFile(path.join(directory, file), "utf8");
    const stamped = stampHfIdsInPlace(text);
    const { document } = parseHTML(/^\s*(?:<!doctype|<html)/i.test(stamped) ? stamped : `<html><body>${stamped}</body></html>`);
    walkCompositionDescendants(document, (node) => {
      const composition = node.getAttribute("data-composition-id");
      const scene = node.closest("[data-composition-id]")?.getAttribute("data-composition-id");
      const matches = targets.filter((target) => composition ? !target.tag && target.id === composition : target.tag && (target.sourceId && target.sourceId === node.id || (target.hfId ?? target.id) === node.getAttribute("data-hf-id")) && (!scene || target.sceneId === scene));
      if (matches.length !== 1) return;
      const target = matches[0];
      const identity = node.id ? `id="${node.id}"` : `data-composition-id="${composition}"`;
      const offset = text.indexOf(identity);
      target.sourceLocation = { file, line: offset < 0 ? 1 : text.slice(0, offset).split("\n").length, selector: node.id ? `[id=${JSON.stringify(node.id)}]` : `[data-hf-id=${JSON.stringify(node.getAttribute("data-hf-id"))}]` };
    });
  }
  return description;
}
