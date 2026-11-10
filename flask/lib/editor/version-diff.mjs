import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { parseHTML } from "linkedom";
import postcss from "postcss";
import { parseGsapScriptAcornForWrite, scriptShape } from "@hyperframes/parsers/gsap-parser-acorn";
import { walkCompositionDescendants } from "@hyperframes/parsers/hf-ids";
import { atomic, checkpoints, json, meta, sourceFiles } from "./storage.mjs";
import { checkpointPreview } from "./preview.mjs";

const execute = promisify(execFile);
const schema = 1;
const normalize = (value) => String(value || "").replace(/\s+/g, " ").trim();
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fields = { "data-start": "Start", "data-duration": "Duration", "data-end": "End", "data-track-index": "Layer", "data-playback-start": "Media offset", "data-media-start": "Media offset", "data-playback-rate": "Speed", "data-volume": "Volume", volume: "Volume", src: "Media", class: "Class", style: "Style", text: "Text", content: "Markup" };
const styleLabels = { color: "Text color", "font-size": "Font size", "font-family": "Typeface", "font-weight": "Font weight", background: "Background", "background-color": "Background color", opacity: "Opacity", transform: "Transform", filter: "Filter", padding: "Padding", "border-radius": "Corner radius" };
const attr = (node) => Object.fromEntries([...node.attributes].filter(({ name }) => name !== "data-hf-id").map(({ name, value }) => [name, value]).sort(([a], [b]) => a.localeCompare(b)));
const key = (target) => target.kind === "layer" ? `layer:${target.sceneId}:${target.sourceId || target.id}` : `${target.kind}:${target.id}`;

async function hash(file) {
  const value = createHash("sha256");
  for await (const chunk of createReadStream(file)) value.update(chunk);
  return value.digest("hex");
}
function localDocument(html) {
  return parseHTML(/^\s*(?:<!doctype|<html)/i.test(html) ? html : `<html><head></head><body>${html}</body></html>`).document;
}
function lineAt(text, position) { return text.slice(0, position).split("\n").length; }
function sourcePosition(text, node) {
  const identities = [node.hasAttribute("data-composition-id") && ["data-composition-id", node.getAttribute("data-composition-id")], node.id && ["id", node.id], node.hasAttribute("data-hf-id") && ["data-hf-id", node.getAttribute("data-hf-id")]].filter(Boolean);
  for (const [name, value] of identities) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = new RegExp(`\\b${name}\\s*=\\s*(["'])${escaped}\\1`).exec(text);
    if (found) return lineAt(text, text.lastIndexOf("<", found.index));
  }
  return 1;
}
async function snapshot(project, id) {
  const directory = meta(project, `checkpoints/${id}/source`);
  const { info, html } = await checkpointPreview(project, id);
  const document = localDocument(html);
  const root = document.querySelector("[data-composition-id]");
  const scenes = info.scenes || [];
  const targets = [
    { kind: "composition", id: root.getAttribute("data-composition-id"), name: "Video", selector: `[data-composition-id="${root.getAttribute("data-composition-id")}"]`, start: 0, duration: info.duration },
    ...scenes.filter((scene) => scene.id !== root.getAttribute("data-composition-id")).map((scene) => ({ ...scene, kind: "scene", selector: `[data-composition-id="${scene.id}"]` })),
    ...(info.elements || []).map((element) => ({ ...element, mediaSource: element.source, kind: "layer", sceneName: scenes.find((scene) => scene.id === element.sceneId)?.name })),
  ].map((target) => ({ ...target, node: document.querySelector(target.selector) }));
  const files = new Map();
  for (const file of await sourceFiles(directory)) files.set(file, { file, path: path.join(directory, file), hash: await hash(path.join(directory, file)) });
  for (const source of files.values()) {
    if (!/\.(html|css|js|mjs|json)$/i.test(source.file)) continue;
    source.text = await readFile(source.path, "utf8");
    if (!source.file.endsWith(".html")) continue;
    source.document = localDocument(source.text);
    walkCompositionDescendants(source.document, (node) => {
      if (node.tagName === "TEMPLATE") return;
      const composition = node.getAttribute("data-composition-id");
      const parent = node.closest("[data-composition-id]")?.getAttribute("data-composition-id");
      const target = targets.find((item) => composition ? item.kind !== "layer" && item.id === composition : item.kind === "layer" && (node.id && node.id === item.sourceId || node.getAttribute("data-hf-id") === item.id) && (!parent || parent === item.sceneId));
      if (target) { target.authored = node; target.source = { file: source.file, line: sourcePosition(source.text, node) }; }
    });
  }
  return { id, info, directory, document, targets, files };
}
function side(target) {
  if (!target) return null;
  const { id, kind, name, sceneId, sceneName, selector, start, duration, source, tag, mediaStart, playbackRate, mediaSource } = target;
  return { id, kind, name, selector, start, duration, ...(tag ? { tag, mediaStart, playbackRate, mediaSource: mediaSource || null } : {}), ...(sceneId ? { sceneId } : {}), ...(sceneName ? { sceneName } : {}), ...(typeof source === "object" ? { source } : {}) };
}
function properties(target, all) {
  const node = target.authored || target.node;
  if (!node) return {};
  const copy = node.cloneNode(true);
  for (const child of all) {
    if (child === target) continue;
    try { copy.querySelectorAll(child.sourceId ? `[id=${JSON.stringify(child.sourceId)}]` : child.selector).forEach((element) => element.remove()); } catch {}
  }
  copy.querySelectorAll("script,style").forEach((element) => element.remove());
  copy.querySelectorAll("[data-hf-id]").forEach((element) => element.removeAttribute("data-hf-id"));
  const attributes = attr(node);
  if (attributes.style) {
    try {
      postcss.parse(`a{${attributes.style}}`).walkDecls((declaration) => { attributes[`style:${declaration.prop}`] = declaration.value; });
      delete attributes.style;
    } catch {}
  }
  return { ...attributes, text: normalize(copy.textContent), content: normalize(copy.innerHTML) };
}
function targetsFor(snapshot, selector) {
  try {
    const result = new Set();
    for (const node of snapshot.document.querySelectorAll(selector)) {
      let current = node;
      while (current) {
        const target = snapshot.targets.find((item) => item.node === current);
        if (target) { result.add(target); break; }
        current = current.parentElement;
      }
      if (!current) result.add(snapshot.targets[0]);
    }
    return [...result];
  } catch { return []; }
}
function styleRules(source) {
  const sheets = source.file.endsWith(".css") ? [{ text: source.text, line: 1 }] : source.document ? [...source.document.querySelectorAll("style")].map((node) => ({ text: node.textContent, line: lineAt(source.text, source.text.indexOf(node.textContent)) })) : [];
  const rules = new Map();
  for (const [sheetIndex, sheet] of sheets.entries()) {
    try {
      postcss.parse(sheet.text).walkRules((rule) => {
        const ancestors = [];
        for (let parent = rule.parent; parent && parent.type !== "root"; parent = parent.parent) if (parent.type === "atrule") ancestors.unshift(`@${parent.name} ${parent.params}`);
        const base = `${sheetIndex}:${ancestors.join("/")}:${rule.selector}`;
        let id = base;
        for (let index = 1; rules.has(id); index++) id = `${base}:${index}`;
        const declarations = {};
        for (const item of rule.nodes || []) if (item.type === "decl") declarations[item.prop] = `${item.value}${item.important ? " !important" : ""}`;
        rules.set(id, { selector: rule.selector, declarations, source: { file: source.file, line: sheet.line + (rule.source?.start?.line || 1) - 1 } });
      });
    } catch { return null; }
  }
  return rules;
}
function animationValues(animations) {
  const result = {};
  function flatten(value, prefix) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      for (const [name, item] of Object.entries(value)) {
        if (["targetSelector", "resolvedStart"].includes(name)) continue;
        flatten(item, prefix ? `${prefix}.${name}` : name);
      }
    } else result[prefix] = typeof value === "object" ? JSON.stringify(value) : String(value);
  }
  animations.forEach((animation, index) => flatten(animation, animations.length > 1 ? `Tween ${index + 1}` : ""));
  return result;
}
function animations(source) {
  const scripts = /\.(m?js)$/.test(source.file) ? [{ text: source.text, line: 1 }] : source.document ? [...source.document.querySelectorAll("script:not([src])")].map((node) => ({ text: node.textContent, line: lineAt(source.text, source.text.indexOf(node.textContent)) })) : [];
  const entries = new Map();
  const remainders = [];
  for (const [index, script] of scripts.entries()) {
    const parsed = parseGsapScriptAcornForWrite(script.text);
    let remainder = script.text;
    for (const item of [...(parsed?.located || [])].sort((a, b) => b.call.node.start - a.call.node.start)) remainder = remainder.slice(0, item.call.node.start) + remainder.slice(item.call.node.end);
    remainders.push(scriptShape(remainder) || normalize(remainder));
    for (const item of parsed?.located || []) {
      const animation = Object.fromEntries(Object.entries(item.animation).filter(([name]) => !["id", "provenance"].includes(name)));
      const selector = item.call.selector;
      const entryKey = `${index}:${selector}`;
      const value = entries.get(entryKey) || { selector, values: [], source: { file: source.file, line: script.line + lineAt(script.text, item.call.node.start) - 1 } };
      value.values.push(animation);
      entries.set(entryKey, value);
    }
  }
  return { entries, remainder: remainders };
}
async function fileDiff(before, after) {
  const file = (after || before).file;
  const text = before?.text !== undefined || after?.text !== undefined;
  let patch = null;
  let truncated = false;
  if (text) {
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
  return { file, status: !before ? "added" : !after ? "removed" : "modified", binary: !text, patch, truncated };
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
  function changeFor(old, next) {
    const target = next || old;
    const id = key(target);
    if (!changes.has(id)) changes.set(id, { id, kind: target.kind, status: !old ? "added" : !next ? "removed" : "modified", name: target.name, sceneName: target.sceneName || (target.kind === "scene" ? target.name : null), before: side(old), after: side(next), properties: [] });
    return changes.get(id);
  }
  function add(old, next, property, label, from, to, source) {
    if (equal(from, to)) return;
    const change = changeFor(old, next);
    if (!change.properties.some((item) => item.property === property)) change.properties.push({ property, label, before: from ?? null, after: to ?? null, source: source || next?.source || old?.source });
  }
  const oldTargets = new Map(before.targets.map((target) => [key(target), target]));
  const newTargets = new Map(after.targets.map((target) => [key(target), target]));
  for (const id of new Set([...oldTargets.keys(), ...newTargets.keys()])) {
    const old = oldTargets.get(id), next = newTargets.get(id);
    if (!old || !next) { changeFor(old, next); continue; }
    const a = properties(old, before.targets), b = properties(next, after.targets);
    for (const property of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (property === "content" && a.text !== b.text) continue;
      add(old, next, property, fields[property] || (property.startsWith("style:") ? styleLabels[property.slice(6)] || property.slice(6) : property), a[property], b[property]);
    }
  }
  const files = [];
  for (const file of new Set([...before.files.keys(), ...after.files.keys()])) {
    const old = before.files.get(file), next = after.files.get(file);
    if (old?.hash === next?.hash) continue;
    files.push(await fileDiff(old, next));
    let attributed = false, unknown = false;
    const aRules = old && styleRules(old), bRules = next && styleRules(next);
    if (aRules === null || bRules === null) unknown = true;
    for (const id of new Set([...(aRules?.keys() || []), ...(bRules?.keys() || [])])) {
      const a = aRules?.get(id), b = bRules?.get(id);
      if (equal(a?.declarations, b?.declarations)) continue;
      const oldMatches = a ? targetsFor(before, a.selector) : [], newMatches = b ? targetsFor(after, b.selector) : [];
      if (!oldMatches.length && !newMatches.length) unknown = true;
      for (const targetId of new Set([...oldMatches, ...newMatches].map(key))) {
        const oldTarget = oldTargets.get(targetId), newTarget = newTargets.get(targetId);
        attributed = true;
        for (const property of new Set([...Object.keys(a?.declarations || {}), ...Object.keys(b?.declarations || {})])) add(oldTarget, newTarget, `css:${id}:${property}`, styleLabels[property] || `CSS ${property}`, a?.declarations[property], b?.declarations[property], b?.source || a?.source);
      }
    }
    const aScripts = old && animations(old), bScripts = next && animations(next);
    if (!equal(aScripts?.remainder || [], bScripts?.remainder || [])) unknown = true;
    for (const id of new Set([...(aScripts?.entries.keys() || []), ...(bScripts?.entries.keys() || [])])) {
      const a = aScripts?.entries.get(id), b = bScripts?.entries.get(id);
      if (equal(a?.values, b?.values)) continue;
      const oldMatches = a ? targetsFor(before, a.selector) : [], newMatches = b ? targetsFor(after, b.selector) : [];
      if (!oldMatches.length && !newMatches.length) unknown = true;
      for (const targetId of new Set([...oldMatches, ...newMatches].map(key))) {
        attributed = true;
        const from = animationValues(a?.values || []), to = animationValues(b?.values || []);
        for (const property of new Set([...Object.keys(from), ...Object.keys(to)])) {
          const label = property.replace("fromProperties.", "Starting ").replace("properties.", "");
          add(oldTargets.get(targetId), newTargets.get(targetId), `animation:${file}:${id}:${property}`, `Animation ${label}`, from[property], to[property], b?.source || a?.source);
        }
      }
    }
    for (const target of [...before.targets, ...after.targets]) if (target.source?.file === file && changes.has(key(target))) attributed = true;
    if (!attributed || unknown) changes.set(`file:${file}`, { id: `file:${file}`, kind: "file", status: !old ? "added" : !next ? "removed" : "modified", name: file, before: null, after: null, properties: [{ property: "source", label: unknown ? "Additional source changes" : "Source changed", before: old ? file : null, after: next ? file : null, source: { file, line: 1 } }] });
  }
  const result = { schema, beforeId, afterId, beforeDuration: before.info.duration, afterDuration: after.info.duration, changes: [...changes.values()], files, summary: changes.size ? `${changes.size} changed ${changes.size === 1 ? "target" : "targets"} · ${files.length} ${files.length === 1 ? "file" : "files"}` : "No source changes" };
  await atomic(cache, result);
  return result;
}
