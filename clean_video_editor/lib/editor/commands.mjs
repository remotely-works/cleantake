import { readFile } from "node:fs/promises";
import { scanHtmlOpeningTags, decodeAuthoredAttribute } from "@hyperframes/parsers/html-attribute-spans";
import { applyChange } from "./changes.mjs";
import { sourceFiles, safeFile, atomic } from "./storage.mjs";

export async function applyCommand(project, input) {
  if (input.type !== "subtitles.visibility" || typeof input.enabled !== "boolean") throw new Error("Unknown project command");
  return applyChange(project, { kind: "command", command: "subtitles", text: `/subtitles ${input.enabled ? "show" : "hide"}`, references: input.references || [] }, async () => {
    let matches = 0;
    for (const relative of await sourceFiles(project.directory)) {
      if (!relative.endsWith(".html")) continue;
      const file = await safeFile(project.directory, relative);
      let source = await readFile(file, "utf8");
      const edits = [];
      for (const tag of scanHtmlOpeningTags(source)) {
        const captions = tag.attributes.some((item) => item.name === "data-track-kind" && decodeAuthoredAttribute(item.value) === "captions");
        if (!captions) continue;
        matches++;
        const hidden = tag.attributes.find((item) => item.name === "data-hidden");
        if (input.enabled && hidden) edits.push({ start: hidden.start, end: hidden.end, text: "" });
        if (!input.enabled && !hidden) edits.push({ start: tag.bodyEnd, end: tag.bodyEnd, text: " data-hidden" });
      }
      for (const edit of edits.sort((a, b) => b.start - a.start)) source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
      if (edits.length) await atomic(file, source);
    }
    if (!matches) throw new Error("No spoken subtitle track found");
  });
}
