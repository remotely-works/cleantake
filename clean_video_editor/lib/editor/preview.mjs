import { publishState } from "./project-state.mjs";
import { sourceDescription } from "./source-description.mjs";
import { transcriptQuotes } from "./transcripts.mjs";
import { selectionBridge } from "./selection-bridge.mjs";
import { versionReviewBridge } from "./version-review-bridge.mjs";
import { viewContextBridge } from "./view-context-bridge.mjs";
import { layerVisibilityBridge } from "./layer-visibility-bridge.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  bundleToSingleHtml,
  validateHyperframeHtmlContract,
} from "@hyperframes/core/compiler";
import { parseHTML } from "linkedom";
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
      build(project).then(async (info) => { await publishState(project); return info; }).finally(() => inflight.delete(project.id)),
    );
  return inflight.get(project.id);
}

export async function build(project) {
  const hash = await signature(project);
  const old = await json(meta(project, "preview.json"));
  if (
    old?.schema === 10 &&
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
    const { duration, width, height, scenes, elements, subtitles, transcripts } = await sourceDescription(project.directory, html);
    const base = "/api/editor/projects/" + project.id + "/files/";
    html = html.replace(/<head([^>]*)>/i, '<head$1><base href="' + base + '">');
    html = html.replace(
      /<\/body>/i,
      '<script src="/api/editor/bridge.js"></script></body>',
    );
    const info = {
      schema: 10,
      sourceHash: hash,
      revision: hash.slice(0, 12),
      duration,
      width,
      height,
      scenes,
      elements,
      subtitles,
      transcripts,
      at: now(),
      error: null,
    };
    info.assets = await assetList(project);
    info.transcripts = await transcriptQuotes(project, info);
    await atomic(meta(project, "preview.html"), html);
    await atomic(meta(project, "preview.json"), info);
    return info;
  } catch (error) {
    const failed = {
      ...old,
      schema: 10,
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
  if (cached?.schema === 10) return { info: cached, html: await readFile(path.join(directory, "preview.html"), "utf8") };
  let html = await bundleToSingleHtml(path.join(directory, "source"), {
    runtime: "inline", inlineAssets: false, stampHfIds: true, staticGuard: true,
  });
  const info = { schema: 10, revision: saved.signature.slice(0, 12), ...await sourceDescription(path.join(directory, "source"), html) };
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
export const bridge = String.raw`(()=>{function fit(){const root=document.querySelector('[data-composition-id]');if(root){const width=Number(root.dataset.width)||1920,height=Number(root.dataset.height)||1080;root.style.transformOrigin='top left';root.style.transform='scale('+Math.min(innerWidth/width,innerHeight/height)+')';document.body.style.margin='0';document.body.style.overflow='hidden'}}addEventListener('resize',fit);addEventListener('load',()=>{fit();for(const timeline of Object.values(window.__timelines||{}))if(timeline&&typeof timeline.seek==='function')timeline.pause().seek(0,false);parent.postMessage({flask:true,type:'ready'},location.origin)})})();` + viewContextBridge + versionReviewBridge + selectionBridge + layerVisibilityBridge;
