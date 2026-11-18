import { publishState } from "./project-state.mjs";
import { sourceDescription } from "./source-description.mjs";
import { transcriptQuotes } from "./transcripts.mjs";
import { withBridge } from "./bridge.mjs";
import { readFile, stat } from "node:fs/promises";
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

const previewSchema = 13;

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
    old?.schema === previewSchema &&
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
    html = withBridge(html, "/api/editor/projects/" + project.id + "/files/");
    const info = {
      schema: previewSchema,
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
    info.assets = await assetList(project, elements);
    info.transcripts = await transcriptQuotes(project, info);
    await atomic(meta(project, "preview.html"), html);
    await atomic(meta(project, "preview.json"), info);
    return info;
  } catch (error) {
    if (await signature(project) !== hash) return { ...old, schema: previewSchema, error: String(error.message), at: now() };
    const failed = {
      ...old,
      schema: previewSchema,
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
  if (cached?.schema === previewSchema) return { info: cached, html: await readFile(path.join(directory, "preview.html"), "utf8") };
  const html = await bundleToSingleHtml(path.join(directory, "source"), {
    runtime: "inline", inlineAssets: false, stampHfIds: true, staticGuard: true,
  });
  const info = { schema: previewSchema, revision: saved.signature.slice(0, 12), ...await sourceDescription(path.join(directory, "source"), html) };
  await atomic(path.join(directory, "preview.html"), html);
  await atomic(path.join(directory, "preview.json"), info);
  return { info, html };
}

const mediaTypes = [["video", /\.(mp4|mov|webm)$/i], ["audio", /\.(wav|mp3|m4a|flac|ogg)$/i], ["image", /\.(png|jpe?g|svg|webp|gif|avif)$/i], ["font", /\.(otf|ttf|woff2?)$/i]];
/** List the project's media files with their size, the source files that mention them, and the timeline layers that play them. */
export async function assetList(project, elements = []) {
  const files = await sourceFiles(project.directory);
  const sources = await Promise.all(files.filter((file) => /\.(html|css|js|mjs|json)$/i.test(file)).map(async (file) => [file, await readFile(path.join(project.directory, file), "utf8")]));
  const assets = [];
  for (const file of files) {
    const type = mediaTypes.find(([, pattern]) => pattern.test(file))?.[0];
    if (!type) continue;
    const name = path.basename(file);
    assets.push({
      path: file, name, type, size: (await stat(path.join(project.directory, file))).size,
      usedBy: sources.filter(([source, content]) => source !== file && content.includes(name)).map(([source]) => source),
      layers: elements.filter((element) => element.source && path.basename(element.source.split(/[?#]/)[0]) === name).map((element) => element.name),
    });
  }
  return assets;
}
