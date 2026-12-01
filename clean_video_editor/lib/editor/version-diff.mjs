import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { atomic, checkpoints, json, meta, sourceFiles } from "./storage.mjs";
import { checkpointPreview } from "./preview.mjs";

const execute = promisify(execFile);
const schema = 2;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function hash(file) {
  const value = createHash("sha256");
  for await (const chunk of createReadStream(file)) value.update(chunk);
  return value.digest("hex");
}

async function snapshot(project, id) {
  const directory = meta(project, `checkpoints/${id}/source`);
  const { info } = await checkpointPreview(project, id);
  const scenes = info.scenes || [];
  const targets = [
    ...scenes.map((scene) => ({ ...scene, kind: "scene" })),
    ...(info.elements || []).map((element) => ({
      ...element,
      mediaSource: element.source,
      kind: "layer",
      sceneName: scenes.find((scene) => scene.id === element.sceneId)?.name || null,
    })),
  ];
  const files = new Map();
  for (const file of await sourceFiles(directory)) {
    const full = path.join(directory, file);
    const entry = { file, path: full, hash: await hash(full) };
    if (/\.(html|css|js|mjs|json)$/i.test(file)) entry.text = await readFile(full, "utf8");
    files.set(file, entry);
  }
  return { id, info, directory, targets, files };
}

function keyOf(target) {
  return target.kind === "layer" ? `layer:${target.sceneId}:${target.id}` : `${target.kind}:${target.id}`;
}

function side(target) {
  if (!target) return null;
  const { id, kind, name, sceneId, sceneName, selector, start, duration, tag, mediaStart, playbackRate, mediaSource, sourceLocation } = target;
  return {
    id, kind, name, selector, start, duration,
    ...(tag ? { tag, mediaStart, playbackRate, mediaSource: mediaSource || null } : {}),
    ...(sceneId ? { sceneId } : {}),
    ...(sceneName ? { sceneName } : {}),
    ...(sourceLocation ? { source: { file: sourceLocation.file, line: sourceLocation.line } } : {}),
  };
}

function targetProps(target) {
  return {
    start: target.start,
    duration: target.duration,
    ...(target.text !== undefined && target.text !== null ? { text: target.text } : {}),
    ...(target.volume !== undefined ? { volume: target.volume } : {}),
    ...(target.mediaSource ? { mediaSource: target.mediaSource } : {}),
    ...(target.poses ? { poses: target.poses } : {}),
    ...(target.motion !== undefined ? { motion: target.motion } : {}),
  };
}

const propLabels = {
  start: "Start",
  duration: "Duration",
  text: "Text",
  volume: "Volume",
  mediaSource: "Media",
  poses: "Poses",
  motion: "Motion module",
};

async function fileDiff(before, after) {
  const file = (after || before).file;
  const isText = before?.text !== undefined || after?.text !== undefined;
  let patch = null;
  let truncated = false;
  if (isText) {
    try {
      await execute("git", ["diff", "--no-index", "--no-ext-diff", "--no-color", "--unified=2", before?.path || "/dev/null", after?.path || "/dev/null"], { maxBuffer: 4 * 1024 * 1024 });
    } catch (error) {
      if (error.code !== 1) throw error;
      const output = error.stdout || "";
      const firstHunk = output.indexOf("@@");
      patch = firstHunk < 0 ? null : output.slice(firstHunk, firstHunk + 40000);
      truncated = firstHunk >= 0 && output.length - firstHunk > 40000;
    }
  }
  return { file, status: !before ? "added" : !after ? "removed" : "modified", binary: !isText, patch, truncated };
}

export async function versionDiff(project, afterId) {
  if (!/^[a-f0-9]{16}$/.test(afterId)) throw new Error("Invalid version");
  const versions = await checkpoints(project);
  const index = versions.findIndex((version) => version.id === afterId);
  if (index < 0) throw new Error("Version not found");
  const beforeId = versions[index + 1]?.id;
  if (!beforeId) return { schema, beforeId: null, afterId, changes: [], files: [], summary: "Initial version" };
  const cache = meta(project, `checkpoints/${afterId}/changes.json`);
  const saved = await json(cache);
  if (saved?.schema === schema && saved.beforeId === beforeId) return saved;

  const [before, after] = await Promise.all([snapshot(project, beforeId), snapshot(project, afterId)]);
  const changes = new Map();
  const oldTargets = new Map(before.targets.map((t) => [keyOf(t), t]));
  const newTargets = new Map(after.targets.map((t) => [keyOf(t), t]));

  for (const id of new Set([...oldTargets.keys(), ...newTargets.keys()])) {
    const old = oldTargets.get(id);
    const next = newTargets.get(id);
    const target = next || old;
    if (!old || !next) {
      changes.set(id, {
        id, kind: target.kind, status: !old ? "added" : "removed",
        name: target.name, sceneName: target.sceneName || (target.kind === "scene" ? target.name : null),
        before: side(old), after: side(next), properties: [],
      });
      continue;
    }
    const a = targetProps(old), b = targetProps(next);
    const props = [];
    for (const prop of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (equal(a[prop], b[prop])) continue;
      props.push({
        property: prop,
        label: propLabels[prop] || prop,
        before: a[prop] ?? null,
        after: b[prop] ?? null,
        source: next.sourceLocation ? { file: next.sourceLocation.file, line: next.sourceLocation.line } : null,
      });
    }
    if (props.length) {
      changes.set(id, {
        id, kind: target.kind, status: "modified",
        name: target.name, sceneName: target.sceneName || (target.kind === "scene" ? target.name : null),
        before: side(old), after: side(next), properties: props,
      });
    }
  }

  const files = [];
  for (const file of new Set([...before.files.keys(), ...after.files.keys()])) {
    const old = before.files.get(file), next = after.files.get(file);
    if (old?.hash === next?.hash) continue;
    files.push(await fileDiff(old, next));
    const attributed = [...changes.values()].some((c) => c.after?.source?.file === file || c.before?.source?.file === file);
    if (!attributed) {
      changes.set(`file:${file}`, {
        id: `file:${file}`, kind: "file", status: !old ? "added" : !next ? "removed" : "modified",
        name: file, before: null, after: null,
        properties: [{ property: "source", label: "Source changed", before: old ? file : null, after: next ? file : null, source: { file, line: 1 } }],
      });
    }
  }

  const result = {
    schema,
    beforeId,
    afterId,
    beforeDuration: before.info.duration,
    afterDuration: after.info.duration,
    changes: [...changes.values()],
    files,
    summary: changes.size ? `${changes.size} changed ${changes.size === 1 ? "target" : "targets"} · ${files.length} ${files.length === 1 ? "file" : "files"}` : "No source changes",
  };
  await atomic(cache, result);
  return result;
}
