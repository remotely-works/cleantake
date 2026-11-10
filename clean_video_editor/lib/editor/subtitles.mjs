import { readFile } from "node:fs/promises";
import path from "node:path";
import { scanHtmlOpeningTags, decodeAuthoredAttribute } from "@hyperframes/parsers/html-attribute-spans";
import { acquire, release, atomic, checkpoint, safeFile, uid, now } from "./storage.mjs";
import { refresh } from "./preview.mjs";
import { projectBrief, validateChoices } from "./brief.mjs";

async function activeHtmlFiles(project) {
  const files = new Set();
  async function visit(relative) {
    const file = await safeFile(project.directory, relative);
    if (files.has(file)) return;
    files.add(file);
    const html = await readFile(file, "utf8");
    for (const tag of scanHtmlOpeningTags(html)) {
      const attr = tag.attributes.find((attr) => attr.name === "data-composition-src");
      if (attr?.kind !== "value") continue;
      const source = decodeAuthoredAttribute(attr.value).split(/[?#]/)[0];
      if (/^(?:https?:|data:|blob:)/.test(source)) continue;
      await visit(path.relative(project.directory, path.resolve(path.dirname(file), source)));
    }
  }
  await visit("index.html");
  return [...files];
}

export async function setSubtitleVisibility(project, input) {
  if (typeof input.enabled !== "boolean") throw new Error("Choose whether subtitles are on or off.");
  const run = { id: uid(), kind: "subtitles", status: "working", at: now(), pid: process.pid };
  await acquire(project, run);
  const originals = new Map();
  try {
    const preview = await refresh(project);
    if (preview.error || preview.revision !== input.revision) throw new Error("The video changed. Try the subtitle change again.");
    if (!preview.subtitles?.length) throw new Error("This video has no subtitle track yet.");
    if (preview.subtitles.every((track) => track.enabled === input.enabled)) {
      await release(project, { ...run, status: "completed", endedAt: now() });
      return { unchanged: true };
    }
    const changes = [];
    for (const file of await activeHtmlFiles(project)) {
      const original = await readFile(file, "utf8");
      const edits = [];
      for (const tag of scanHtmlOpeningTags(original)) {
        const attributes = tag.attributes;
        const kind = attributes.find((attr) => attr.name === "data-track-kind");
        if (kind?.kind !== "value" || decodeAuthoredAttribute(kind.value) !== "captions") continue;
        const hidden = attributes.find((attr) => attr.name === "data-hidden");
        if (input.enabled && hidden) edits.push({ start: hidden.start, end: hidden.end, text: "" });
        if (!input.enabled && !hidden) edits.push({ start: tag.bodyEnd, end: tag.bodyEnd, text: " data-hidden" });
      }
      if (!edits.length) continue;
      let updated = original;
      for (const edit of edits.sort((a, b) => b.start - a.start)) updated = updated.slice(0, edit.start) + edit.text + updated.slice(edit.end);
      changes.push({ file, original, updated });
    }
    if (!changes.length) throw new Error("Could not locate the subtitle source.");
    await checkpoint(project, "Before subtitle visibility", run.id);
    const brief = await projectBrief(project);
    for (const change of changes) { originals.set(change.file, change.original); await atomic(change.file, change.updated); }
    const updated = await refresh(project);
    if (updated.error) throw new Error(updated.error);
    const conflicts = await validateChoices(project, brief);
    if (conflicts.length) throw new Error("This change conflicts with protected choices: " + conflicts.map((item) => item.text).join("; "));
    const saved = await checkpoint(project, input.enabled ? "Show subtitles" : "Hide subtitles", run.id);
    await release(project, { ...run, status: "completed", endedAt: now() });
    return saved;
  } catch (error) {
    for (const [file, original] of originals) await atomic(file, original);
    if (originals.size) await refresh(project);
    await release(project, { ...run, status: "failed", endedAt: now(), error: error.message });
    throw error;
  }
}
