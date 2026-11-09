import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  bundleToSingleHtml,
  validateHyperframeHtmlContract,
} from "@hyperframes/core/compiler";
import { parseHTML } from "linkedom";
import { readMediaOffsetSeconds, readPlaybackRate } from "@hyperframes/parsers/media-duration";
import {
  atomic,
  meta,
  json,
  signature,
  sourceFiles,
  now,
  safeFile,
} from "./storage.mjs";

const inflight = new Map();
export function refresh(project) {
  if (!inflight.has(project.id))
    inflight.set(
      project.id,
      build(project).finally(() => inflight.delete(project.id)),
    );
  return inflight.get(project.id);
}
function number(node, key, fallback = 0) {
  const value = Number(node?.getAttribute(key));
  return Number.isFinite(value) ? value : fallback;
}
function absoluteTime(node, root) {
  let value = 0;
  for (let el = node; el && el !== root; el = el.parentElement)
    value += number(el, "data-start");
  return value;
}
function describe(html) {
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
      (el) =>
        !el.parentElement?.closest("[data-composition-id]") ||
        el.parentElement.closest("[data-composition-id]") === root,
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
  const elements = [
    ...document.querySelectorAll(
      "h1,h2,h3,video,audio,img,[data-track-index]",
    ),
  ]
    .filter(
      (el) =>
        el !== root &&
        !el.hasAttribute("data-composition-id") &&
        !["SCRIPT", "STYLE"].includes(el.tagName),
    )
    .map((el, i) => {
      const comp = el.closest("[data-composition-id]");
      const tag = el.tagName.toLowerCase();
      return {
        id: el.getAttribute("data-hf-id") || el.id || "element-" + i,
        name:
          el.getAttribute("data-name") ||
          el.getAttribute("aria-label") ||
          (tag === "audio"
            ? el.getAttribute("data-audio-group") || "Audio"
            : el.textContent?.trim().slice(0, 65)) ||
          el.id ||
          tag,
        tag,
        sourceId: el.id || null,
        sceneId: comp?.getAttribute("data-composition-id"),
        start: absoluteTime(el, root),
        duration: number(
          el,
          "data-duration",
          number(comp, "data-duration", duration),
        ),
        track: number(el, "data-track-index"),
        source: el.getAttribute("src"),
        mediaStart: readMediaOffsetSeconds((key) => el.getAttribute(key)),
        playbackRate: readPlaybackRate((key) => el.getAttribute(key)),
        text: ["h1", "h2", "h3", "p"].includes(tag)
          ? el.textContent.trim()
          : null,
        selector: el.getAttribute("data-hf-id")
          ? '[data-hf-id="' + el.getAttribute("data-hf-id") + '"]'
          : el.id
            ? "#" + el.id
            : tag,
      };
    });
  return {
    duration, width, height, elements,
    scenes: scenes.length ? scenes : [{ id: root.getAttribute("data-composition-id"), name: "Video", start: 0, duration }],
  };
}

export async function build(project) {
  const hash = await signature(project);
  const old = await json(meta(project, "preview.json"));
  if (
    old?.schema === 3 &&
    (old?.sourceHash === hash || old?.failedHash === hash)
  )
    return old;
  try {
    let html = await bundleToSingleHtml(project.directory, {
      runtime: "inline",
      inlineAssets: false,
      stampHfIds: true,
      staticGuard: true,
    });
    const guard = await validateHyperframeHtmlContract(
      await readFile(path.join(project.directory, "index.html"), "utf8"),
      { dir: project.directory },
    );
    if (!guard.isValid) throw new Error(guard.missingKeys.join("; "));
    const { document } = parseHTML(html);
    for (const element of document.querySelectorAll(
      "img[src],video[src],audio[src],source[src]",
    )) {
      const source = element.getAttribute("src");
      if (source && !/^(?:https?:|data:|blob:|\/|#)/.test(source))
        await safeFile(
          project.directory,
          decodeURIComponent(source.split(/[?#]/)[0]),
        );
    }
    const { duration, width, height, scenes, elements } = describe(html);
    const base = "/api/editor/projects/" + project.id + "/files/";
    html = html.replace(/<head([^>]*)>/i, '<head$1><base href="' + base + '">');
    html = html.replace(
      /<\/body>/i,
      '<script src="/api/editor/bridge.js"></script></body>',
    );
    const info = {
      schema: 3,
      sourceHash: hash,
      revision: hash.slice(0, 12),
      duration,
      width,
      height,
      scenes,
      elements,
      at: now(),
      error: null,
    };
    await atomic(meta(project, "preview.html"), html);
    await atomic(meta(project, "preview.json"), info);
    return info;
  } catch (error) {
    const failed = {
      ...old,
      schema: 3,
      failedHash: hash,
      error: String(error.message),
      at: now(),
    };
    await atomic(meta(project, "preview.json"), failed);
    return failed;
  }
}
const checkpointJobs = new Map();
export function checkpointPreview(project, id) {
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error("Invalid version");
  const key = project.id + ":" + id;
  if (!checkpointJobs.has(key)) checkpointJobs.set(key, buildCheckpointPreview(project, id).finally(() => checkpointJobs.delete(key)));
  return checkpointJobs.get(key);
}
async function buildCheckpointPreview(project, id) {
  const directory = meta(project, "checkpoints/" + id);
  const saved = await json(path.join(directory, "checkpoint.json"));
  if (!saved) throw new Error("Version not found");
  const cached = await json(path.join(directory, "preview.json"));
  if (cached?.schema === 3) return { info: cached, html: await readFile(path.join(directory, "preview.html"), "utf8") };
  let html = await bundleToSingleHtml(path.join(directory, "source"), {
    runtime: "inline", inlineAssets: false, stampHfIds: true, staticGuard: true,
  });
  const info = { schema: 3, revision: saved.signature.slice(0, 12), ...describe(html) };
  const base = `/api/editor/projects/${project.id}/checkpoints/${id}/files/`;
  html = html.replace(/<head([^>]*)>/i, '<head$1><base href="' + base + '">');
  html = html.replace(/<\/body>/i, '<script src="/api/editor/bridge.js"></script></body>');
  await atomic(path.join(directory, "preview.html"), html);
  await atomic(path.join(directory, "preview.json"), info);
  return { info, html };
}

export async function assetList(project) {
  return (await sourceFiles(project.directory))
    .filter((file) =>
      /\.(mp4|mov|webm|wav|mp3|m4a|flac|png|jpe?g|svg|webp|gif)$/i.test(file),
    )
    .map((file) => ({
      path: file,
      name: path.basename(file),
      type: /\.(mp4|mov|webm)$/i.test(file)
        ? "video"
        : /\.(wav|mp3|m4a|flac)$/i.test(file)
          ? "audio"
          : "image",
    }));
}
export const bridge = String.raw`(()=>{let playing=false,time=0,selected=null;function fit(){const root=document.querySelector('[data-composition-id]');if(root){const width=Number(root.dataset.width)||1920,height=Number(root.dataset.height)||1080;root.style.transformOrigin='top left';root.style.transform='scale('+Math.min(innerWidth/width,innerHeight/height)+')';document.body.style.margin='0';document.body.style.overflow='hidden'}}addEventListener('resize',fit);const timelines=()=>Object.values(window.__timelines||{}).filter(t=>t&&typeof t.seek==='function');function seek(t){time=Math.max(0,t);for(const tl of timelines())tl.pause().seek(time,false)}function send(type,data){parent.postMessage({flask:true,type,...data},location.origin)}function outline(el){document.querySelectorAll('[data-flask-selected]').forEach(n=>{n.style.outline=n.dataset.flaskOutline||'';n.removeAttribute('data-flask-selected')});if(el){el.dataset.flaskOutline=el.style.outline;el.dataset.flaskSelected='true';el.style.outline='3px solid #8a90ff'}}window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==location.origin||!e.data?.flask)return;const m=e.data;if(m.type==='seek'){playing=false;seek(m.time)}if(m.type==='play'){playing=true;timelines().forEach(t=>t.play())}if(m.type==='pause'){playing=false;timelines().forEach(t=>t.pause())}if(m.type==='select'){selected=m.selector;try{outline(document.querySelector(selected))}catch{}}});document.addEventListener('click',e=>{e.preventDefault();const el=e.target.closest('[data-hf-id],h1,h2,h3,video,img,[data-track-index]');if(!el)return;outline(el);const root=document.querySelector('[data-composition-id]');let start=0;for(let n=el;n&&n!==root;n=n.parentElement)start+=Number(n.dataset.start||0);const r=el.getBoundingClientRect();send('selection',{selection:{id:el.dataset.hfId||el.id,selector:el.dataset.hfId?'[data-hf-id="'+el.dataset.hfId+'"]':el.id?'#'+el.id:el.tagName.toLowerCase(),name:el.dataset.name||el.textContent?.trim().slice(0,65)||el.id||el.tagName,text:el.textContent?.trim().slice(0,400),sceneId:el.closest('[data-composition-id]')?.dataset.compositionId,start,time:window.__player?.getTime?.()||time,box:{x:r.x/innerWidth,y:r.y/innerHeight,width:r.width/innerWidth,height:r.height/innerHeight}}})},true);window.addEventListener('load',()=>{fit();seek(0);send('ready',{})});})();`;
