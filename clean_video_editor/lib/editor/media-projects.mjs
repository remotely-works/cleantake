import { cp, mkdir } from "node:fs/promises";
import path from "node:path";
import { atomic, json, listProjects, meta, projectsRoot, registerProject, uid, updateProject } from "./storage.mjs";
import { applyChange } from "./changes.mjs";
import { refresh } from "./preview.mjs";

const jobs = new Map();
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
export function importMediaProject(asset, versions, readMedia, feedback = [], members = []) {
  const previous = jobs.get(asset.id) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => importProject(asset, versions, readMedia, feedback, members));
  jobs.set(asset.id, next);
  return next.finally(() => { if (jobs.get(asset.id) === next) jobs.delete(asset.id); });
}
async function importProject(asset, versions, readMedia, feedback, members) {
  let project = (await listProjects()).find((item) => item.assetId === asset.id);
  for (const version of [...versions].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (version.status !== "ready" || version.deletedAt) continue;
    const media = version.proxyFile || version.file;
    if (!/^(video|audio|image)\//.test(media.mime) || media.mime === "video/youtube") continue;
    if (project?.mediaVersions?.[version.id]?.fileKey === media.key) continue;
    const directory = project?.directory || path.join(projectsRoot, uid());
    const extension = path.extname(media.name) || (media.mime.startsWith("audio/") ? ".wav" : media.mime.startsWith("image/") ? ".png" : ".mp4");
    const relative = `assets/${version.id}${extension}`;
    const duration = version.duration || 5;
    const width = version.width || 1920, height = version.height || 1080;
    const tag = media.mime.startsWith("audio/") ? "audio" : media.mime.startsWith("image/") ? "img" : "video";
    const html = `<!doctype html><html><head><meta charset="utf-8"><script src="assets/gsap.min.js"></script><style>body{margin:0}#film{position:relative;width:${width}px;height:${height}px;background:#111;overflow:hidden}#source{width:100%;height:100%;object-fit:contain}</style></head><body><main id="film" data-composition-id="film" data-duration="${duration}" data-width="${width}" data-height="${height}"><section id="scene" class="clip" data-composition-id="scene" data-name="${escape(asset.name)}" data-start="0" data-duration="${duration}" data-track-index="0"><${tag} id="source" class="clip" data-name="${escape(version.name)}" src="${relative}" data-start="0" data-duration="${duration}" data-track-index="1"${tag === "video" ? ' data-has-audio="true"' : ""}></${tag}></section></main><script>window.__timelines={film:gsap.timeline({paused:true}).to({},{duration:${duration}},0)}</script></body></html>`;
    const write = async () => {
      await mkdir(path.join(directory, "assets"), { recursive: true });
      await atomic(path.join(directory, relative), await readMedia(media));
      await cp(new URL("../../../node_modules/gsap/dist/gsap.min.js", import.meta.url), path.join(directory, "assets/gsap.min.js"));
      await atomic(path.join(directory, "index.html"), html);
    };
    let saved;
    if (!project) {
      await write();
      project = await registerProject(directory, asset.name);
      saved = await json(meta(project, "current.json"));
    } else saved = await applyChange(project, { kind: "import", text: `Import ${version.name}` }, write);
    project = await updateProject(project.id, { assetId: asset.id, name: asset.name, mediaVersions: { ...project.mediaVersions, [version.id]: { checkpointId: saved.id, fileKey: media.key } } });
  }
  if (!project) return null;
  const existing = new Set((await json(meta(project, "imported-feedback.json"), [])));
  const { message } = await import("./storage.mjs");
  for (const item of feedback) {
    if (existing.has(item.id) || !project.mediaVersions[item.versionId]) continue;
    await message(project, feedbackEntry(item, project, members));
    existing.add(item.id);
  }
  await atomic(meta(project, "imported-feedback.json"), [...existing]);
  await refresh(project);
  return project;
}
export function feedbackEntry(item, project, members = []) {
  return { id: item.id, role: "comment", at: item.createdAt, text: item.body, legacyVersionId: item.versionId,
    authorId: item.authorId, author: members.find((member) => member.id === item.authorId)?.name || item.authorId?.replace(/^guest:/, "") || "Guest",
    selection: item.anchor === "general" ? null : { name: project.name, time: item.timestamp, ...(item.endTimestamp === undefined ? {} : { end: item.endTimestamp }) },
    revision: project.mediaVersions[item.versionId].checkpointId, tags: item.tags, anchor: item.anchor, strokes: (item.strokes || []).map((stroke) => ({ ...stroke, points: stroke.points.map((point) => ({ x: point.x / 1000, y: point.y / 1000 })) })),
    recordingMedia: item.recording, visuals: item.visuals, attachments: item.attachments, transcript: item.transcript,
    segments: item.segments, reviewMoments: item.reviewMoments, waveform: item.waveform, recordingDuration: item.recordingDuration, replyTo: item.replyTo,
  };
}

export async function syncAssetProject(asset) {
  const project = (await listProjects()).find((item) => item.assetId === asset.id);
  if (project) await updateProject(project.id, { name: asset.name, deletedAt: asset.deletedAt || null });
}
