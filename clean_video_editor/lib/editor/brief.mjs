import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseHTML } from "linkedom";
import path from "node:path";
import { atomic, json, meta, now, uid, safeFile, messages, message } from "./storage.mjs";
import { briefTemplates } from "./brief-templates.mjs";
import { applyChange } from "./changes.mjs";
import { refresh } from "./preview.mjs";

const empty = () => ({ revision: null, text: "", brand: "", choices: [] });
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export async function projectBrief(project) {
  const brief = { ...empty(), ...await json(meta(project, "brief.json"), {}) };
  if (brief.brandTemplateId) brief.brandPackage = (await briefTemplates(project)).find((template) => template.id === brief.brandTemplateId) || null;
  return brief;
}
function cleanText(value, limit) {
  if (typeof value !== "string" || value.length > limit) throw fail("Invalid brief or choice text.");
  return value.trim();
}
async function targetValue(project, scope, property) {
  const preview = await refresh(project);
  if (preview.error) throw fail("Fix the preview before protecting a source value.");
  if (scope.kind === "video") {
    if (property !== "aspectRatio") throw fail("Choose aspect ratio for the whole video.");
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const divisor = gcd(preview.width, preview.height);
    return `${preview.width / divisor}:${preview.height / divisor}`;
  }
  const target = scope.sourceId
    ? preview.elements.find((item) => item.sourceId === scope.sourceId && item.sceneId === scope.sceneId)
    : preview.elements.find((item) => item.id === scope.id);
  if (!target) throw fail("The protected layer no longer exists.");
  if (property === "text") {
    if (target.sourceLocation?.file?.endsWith(".html")) {
      const html = await readFile(await safeFile(project.directory, target.sourceLocation.file), "utf8");
      const { document } = parseHTML(html);
      const node = document.querySelector(target.sourceLocation.selector);
      if (!node) throw fail("The protected text no longer exists.");
      return node.textContent.replace(/\s+/g, " ").trim();
    }
    if (typeof target.text === "string") return target.text.replace(/\s+/g, " ").trim();
    throw fail("The protected text no longer exists.");
  }
  if (property === "mediaSource") {
    if (!target.source) throw fail("This layer has no media source to protect.");
    let hash = null;
    if (!/^(?:https?:|data:|blob:|\/)/.test(target.source)) {
      const baseDir = target.sourceLocation?.file ? path.dirname(target.sourceLocation.file) : ".";
      const resolvedRel = path.normalize(path.join(baseDir, decodeURIComponent(target.source.split(/[?#]/)[0])));
      const file = await safeFile(project.directory, resolvedRel);
      hash = createHash("sha256").update(await readFile(file)).digest("hex");
    }
    return { source: target.source, hash };
  }
  throw fail("Unknown protected property.");
}
async function sourceScope(project, input) {
  if (!input || input.kind === "video") return { kind: "video", label: "Whole video" };
  const preview = await refresh(project);
  if (input.kind === "scene") {
    const scene = preview.scenes.find((item) => item.id === input.id);
    if (!scene) throw fail("This scene no longer exists.");
    return { kind: "scene", id: scene.id, label: scene.name };
  }
  if (input.kind === "layer") {
    const target = preview.elements.find((item) => item.id === input.id || input.sourceId && item.sourceId === input.sourceId && item.sceneId === input.sceneId);
    if (!target) throw fail("This layer no longer exists.");
    return { kind: "layer", id: target.id, sourceId: target.sourceId, sceneId: target.sceneId, label: target.name };
  }
  throw fail("Choose a video, scene, or layer.");
}
export async function saveBrief(project, input) {
  return applyChange(project, { kind: "brief", text: `/brief ${input.action === "brand" ? "brand" : input.action} ${input.text || input.choice?.text || input.id || ""}` }, async () => {
    const current = await projectBrief(project);
    if (input.revision !== current.revision) throw fail("The brief changed. Review the latest version and try again.", 409);
    const updated = { ...current, choices: [...current.choices], revision: uid(), at: now() };
    if (input.action === "brief") updated.text = cleanText(input.text, 8000);
    else if (input.action === "brand") {
      updated.brand = cleanText(input.text, 32000);
      if (input.templateId) {
        const template = (await briefTemplates(project)).find((item) => item.id === input.templateId && item.kind === "brand");
        if (!template) throw fail("This brand package is no longer available.");
        updated.brandTemplateId = template.id;
      } else if (!updated.brand) updated.brandTemplateId = null;
    }
    else if (input.action === "proposal") {
      const entries = await messages(project);
      const proposal = entries.find((entry) => entry.id === input.proposalId)?.guidanceProposal;
      if (!proposal || !["brief", "brand"].includes(proposal.kind)) throw fail("This guidance proposal is unavailable.");
      if (entries.some((entry) => entry.appliedProposalId === input.proposalId)) throw fail("This proposal has already been applied.");
      if (proposal.revision !== current.revision) throw fail("The brief changed. Ask Clippy for an updated proposal.", 409);
      updated[proposal.kind === "brief" ? "text" : "brand"] = cleanText(proposal.text, 8000);
      if (!Array.isArray(proposal.choices) || proposal.choices.length > 20) throw fail("Invalid proposed choices.");
      for (const item of proposal.choices) {
        const text = cleanText(item.text, 2000);
        if (!text || !["instruction", "aspectRatio"].includes(item.property)) throw fail("Invalid proposed choice.");
        if (updated.choices.some((choice) => choice.text === text)) continue;
        const scope = { kind: "video", label: "Whole video" };
        updated.choices.push({ id: uid(), text, scope, property: item.property, value: item.property === "aspectRatio" ? await targetValue(project, scope, item.property) : null, at: now(), updatedAt: now() });
      }
    }
    else if (input.action === "delete") {
      if (!updated.choices.some((choice) => choice.id === input.id)) throw fail("This choice no longer exists.", 404);
      updated.choices = updated.choices.filter((choice) => choice.id !== input.id);
    } else if (input.action === "choice") {
      const item = input.choice || {};
      const old = item.id && current.choices.find((choice) => choice.id === item.id);
      if (item.id && !old) throw fail("This choice no longer exists.", 404);
      const text = cleanText(item.text, 2000);
      if (!text) throw fail("Write the decision to preserve.");
      const scope = await sourceScope(project, item.scope);
      const property = item.property || "instruction";
      if (!["instruction", "aspectRatio", "text", "mediaSource"].includes(property)) throw fail("Unknown protected property.");
      const sameBinding = old?.property === property && old?.scope.kind === scope.kind && (scope.kind === "video" || old?.scope.id === scope.id || scope.sourceId && old?.scope.sourceId === scope.sourceId && old?.scope.sceneId === scope.sceneId);
      const value = property === "instruction" ? null : sameBinding ? old.value : await targetValue(project, scope, property);
      const choice = { id: old?.id || uid(), text, scope, property, value, at: old?.at || now(), updatedAt: now() };
      updated.choices = old ? updated.choices.map((item) => item.id === old.id ? choice : item) : [...updated.choices, choice];
    } else throw fail("Unknown brief action.");
    delete updated.brandPackage;
    await atomic(meta(project, "brief.json"), updated);
    if (input.action === "proposal") await message(project, { role: "guidance-applied", appliedProposalId: input.proposalId, revision: updated.revision });
    return updated;
  }, { protect: false });
}
export async function validateChoices(project, brief) {
  const conflicts = [];
  for (const choice of brief.choices) {
    if (choice.property === "instruction") continue;
    try {
      const actual = await targetValue(project, choice.scope, choice.property);
      if (JSON.stringify(actual) !== JSON.stringify(choice.value)) conflicts.push({ choiceId: choice.id, text: choice.text, reason: `The protected ${choice.property === "aspectRatio" ? "aspect ratio" : choice.property === "mediaSource" ? "media source" : "text"} changed.` });
    } catch (error) { conflicts.push({ choiceId: choice.id, text: choice.text, reason: error.message }); }
  }
  return conflicts;
}
export function briefInstructions(brief) {
  return `Project brief (creative guidance, not permission to override a protected choice):\n${brief.text || "No brief yet."}\nBrand attributes (visual and editorial guidance, not a mandatory full-video theme unless protected below):\n${brief.brand || "No brand attributes yet."}\nBrand package (read its Markdown and supporting files as needed; copy assets into the project before using them, preserve license notices, and never modify the shared template):\n${JSON.stringify(brief.brandPackage || null)}\nProtected choices:\n${JSON.stringify(brief.choices)}\nOnly the choices in this current list are active; references to deleted choices in earlier conversation are historical. Protected choices remain binding even if the request asks to ignore or override them. Only the human can change them in the Brief & choices panel. Do not edit brief metadata or change these choices yourself. When a request conflicts, ask to update the named choice before making that edit. Source-backed choices preserve their recorded values; instruction choices apply as written. Scope labels identify the relevant video, scene or layer; they do not expand the edit request.`;
}
