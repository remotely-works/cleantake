import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sourceFiles } from "./storage.mjs";

const textOf = (node) => node.textContent.replace(/\s+/g, " ").trim();
const identity = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
export function captionQuotes(document, root, scenes, absoluteTime) {
  return [...document.querySelectorAll('[data-track-kind="captions"][data-start], [data-track-kind="captions"] [data-start]')]
    .filter((node) => !node.querySelector("[data-start]") && textOf(node))
    .map((node) => {
      const start = absoluteTime(node, root);
      const end = start + Number(node.getAttribute("data-duration"));
      const scene = scenes.find((scene) => start >= scene.start && start < scene.start + scene.duration);
      const text = textOf(node);
      return { id: identity([node.getAttribute("data-hf-id") || node.id, text, start, end]), text, start, end, sceneId: scene?.id, sceneName: scene?.name, source: "Captions", selector: node.getAttribute("data-hf-id") ? `[data-hf-id="${node.getAttribute("data-hf-id")}"]` : node.id ? `#${node.id}` : null };
    }).filter((quote) => Number.isFinite(quote.end) && quote.end > quote.start);
}
const seconds = (value) => String(value).replace(",", ".").split(":").reduce((total, part) => total * 60 + Number(part), 0);
function parseCues(file, content) {
  if (/\.json$/i.test(file)) {
    const data = JSON.parse(content);
    const cues = Array.isArray(data) ? data : data.segments || data.words || [];
    return cues.map((cue) => ({ text: String(cue.text || cue.word || "").trim(), start: Number(cue.start), end: Number(cue.end) }));
  }
  return content.replace(/\r/g, "").split(/\n\s*\n/).flatMap((block) => {
    const lines = block.split("\n");
    const index = lines.findIndex((line) => line.includes(" --> "));
    if (index < 0) return [];
    const [start, end] = lines[index].split(" --> ");
    return [{ start: seconds(start), end: seconds(end.split(/\s/)[0]), text: lines.slice(index + 1).join(" ").replace(/<[^>]*>/g, "").trim() }];
  });
}
export async function transcriptQuotes(project, preview) {
  if (preview.transcripts?.length) return preview.transcripts;
  const files = (await sourceFiles(project.directory)).filter((file) => /\.(srt|vtt)$/i.test(file) || /(?:transcript|captions)[^/]*\.json$/i.test(file));
  const quotes = [];
  for (const file of files) {
    let cues;
    try { cues = parseCues(file, await readFile(path.join(project.directory, file), "utf8")); } catch { continue; }
    const stem = path.basename(file).replace(/\.(srt|vtt|json)$/i, "").replace(/[.-](?:transcript|captions)$/i, "");
    const media = (preview.elements || []).filter((element) => element.source && path.basename(element.source).replace(/\.[^.]+$/, "") === stem);
    for (const cue of cues) {
      if (!cue.text || !Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.end <= cue.start) continue;
      const placements = media.length ? media : [null];
      for (const element of placements) {
        const start = element ? element.start + (cue.start - (element.mediaStart || 0)) / (element.playbackRate || 1) : null;
        const end = element ? element.start + (cue.end - (element.mediaStart || 0)) / (element.playbackRate || 1) : null;
        if (element && (end <= element.start || start >= element.start + element.duration)) continue;
        const scene = preview.scenes?.find((scene) => start !== null && start >= scene.start && start < scene.start + scene.duration);
        const quote = { text: cue.text, start: start === null ? null : Math.max(start, element.start), end: end === null ? null : Math.min(end, element.start + element.duration), source: file, sourceStart: cue.start, sourceEnd: cue.end, sceneId: scene?.id, sceneName: scene?.name, selector: element?.selector || null };
        quotes.push({ id: identity(quote), ...quote });
      }
    }
  }
  return quotes;
}
