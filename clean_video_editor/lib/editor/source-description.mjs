import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseHTML } from "linkedom";
import { getLayerType } from "./layer-types.mjs";
import { json, loadEngineModules, safeFile } from "./storage.mjs";

const identity = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
const roundSec = (frames, fps) => Number((frames / fps).toFixed(6));

function lineOf(text, needle) {
  if (!needle) return 1;
  const idx = text.indexOf(needle);
  return idx < 0 ? 1 : text.slice(0, idx).split("\n").length;
}

/** Describe a Nanoframes film directory from its compiled plan, scene HTMLs, and speech cues. */
export async function sourceDescription(directory, compiledPlan = null) {
  const { compile, groupCaptionLines } = await loadEngineModules();
  const rawPlan = JSON.parse(await readFile(path.join(directory, "edit/shot-plan.json"), "utf8"));
  const plan = compiledPlan || compile(rawPlan);
  const fps = plan.rate[0] / plan.rate[1];
  const duration = roundSec(plan.length, fps);
  const [width, height] = plan.size;

  const scenes = plan.scenes.map((scene) => ({
    id: scene.id,
    name: scene.props?.name || scene.id,
    start: roundSec(scene.start, fps),
    duration: roundSec(scene.duration, fps),
    src: scene.src,
    motion: scene.motion || null,
    poses: scene.poses || {},
    selector: `[data-composition-id="${scene.id}"]`,
    sourceLocation: { file: scene.src, line: 1, selector: "body" },
  }));

  const elements = [];
  const usedIds = new Map();
  const uniqueId = (base) => {
    const count = (usedIds.get(base) || 0) + 1;
    usedIds.set(base, count);
    return count === 1 ? base : `${base}~${count}`;
  };

  for (const scene of plan.scenes) {
    const sceneStart = roundSec(scene.start, fps);
    const sceneDuration = roundSec(scene.duration, fps);
    const file = await safeFile(directory, scene.src);
    const html = await readFile(file, "utf8");
    const { document } = parseHTML(html);
    const nodes = [...document.querySelectorAll("h1,h2,h3,p,img")].filter(
      (el) => !el.closest("script,style"),
    );
    const tagCounts = new Map();
    for (const node of nodes) {
      const tag = node.tagName.toLowerCase();
      const idx = tagCounts.get(tag) || 0;
      tagCounts.set(tag, idx + 1);
      const localSelector = node.id ? `#${node.id}` : `${tag}:nth-of-type(${idx + 1})`;
      const baseId = node.id ? `${scene.id}/${node.id}` : `${scene.id}/${tag}-${idx + 1}`;
      const id = uniqueId(baseId);
      const text = ["h1", "h2", "h3", "p"].includes(tag) ? node.textContent.trim() : null;
      const name =
        node.getAttribute("data-name") ||
        node.getAttribute("aria-label") ||
        node.getAttribute("alt") ||
        (text ? text.slice(0, 65) : null) ||
        node.id ||
        tag;
      const needle = node.id ? `id="${node.id}"` : text ? text.slice(0, 24) : `<${tag}`;
      elements.push({
        id,
        name,
        tag,
        layerType: getLayerType({ tag, name, subtitles: false }),
        sourceId: node.id || null,
        sceneId: scene.id,
        start: sceneStart,
        duration: sceneDuration,
        track: tag === "img" ? 0 : 1,
        hidden: Boolean(node.closest("[data-hidden]")),
        source: node.getAttribute("src") || null,
        mediaStart: 0,
        playbackRate: 1,
        text,
        selector: `scene:${scene.id} ${localSelector}`,
        sourceLocation: {
          file: scene.src,
          line: lineOf(html, needle),
          selector: localSelector,
        },
      });
    }
  }

  const shotPlanText = await readFile(path.join(directory, "edit/shot-plan.json"), "utf8");
  plan.audio.forEach((clip, index) => {
    const rawClip = rawPlan.audio?.[index] || {};
    const id = uniqueId(rawClip.id || `audio-${index + 1}`);
    const sceneMatch = plan.scenes.find((s) => clip.start >= s.start && clip.start < s.end) || plan.scenes[0];
    elements.push({
      id,
      name: rawClip.name || path.basename(clip.src),
      tag: "audio",
      layerType: "audio",
      sourceId: rawClip.id || null,
      sceneId: rawClip.scene || sceneMatch?.id || null,
      audioIndex: index,
      start: roundSec(clip.start, fps),
      duration: roundSec(clip.duration, fps),
      track: 2,
      hidden: clip.gain === 0,
      source: clip.src,
      mediaStart: roundSec(clip.trim, fps),
      playbackRate: 1,
      volume: clip.gain,
      text: null,
      selector: `[data-audio-index="${index}"]`,
      sourceLocation: {
        file: "edit/shot-plan.json",
        line: lineOf(shotPlanText, clip.src),
        selector: `audio[${index}]`,
      },
    });
  });

  const cues = await json(path.join(directory, "edit/speech-cues.json"));
  const subtitles = cues
    ? [
        {
          id: "captions",
          name: "Subtitles",
          sourceId: "captions",
          compositionId: "captions",
          enabled: Boolean(cues.captions),
          style: cues.style || "clean",
        },
      ]
    : [];

  const transcripts = [];
  if (plan.speech?.words?.length) {
    const grouped = groupCaptionLines(plan.speech.words, fps);
    for (const line of grouped) {
      const start = roundSec(line.start, fps);
      const end = roundSec(line.end, fps);
      const scene = scenes.find((s) => start >= s.start && start < s.start + s.duration);
      transcripts.push({
        id: identity([line.text, start, end]),
        text: line.text,
        start,
        end,
        sceneId: scene?.id || null,
        sceneName: scene?.name || null,
        source: "Captions",
        selector: ".nf-caption",
      });
    }
  }

  return { duration, width, height, fps, scenes, elements, subtitles, transcripts };
}
