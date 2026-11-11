import type { ChatReference, EditorState } from "./types";
import { getLayerType, layerKey, layerLabels } from "@/lib/editor/layer-types.mjs";
import { commentReference } from "@/lib/editor/comment-reference.mjs";

export const referenceNames = { video: "Video", asset: "Assets", annotation: "Comments", version: "Versions", scene: "Scenes", layer: "Layers", transcript: "Transcript", agent: "Agent", brief: "Brief", brand: "Brand", template: "Templates" };
const time = (seconds = 0) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
const token = (text: string) => /\s/.test(text) ? `@${JSON.stringify(text)}` : `@${text}`;
export function assetReference(asset: { path: string; name: string }): ChatReference {
  const label = asset.name.replace(/^[a-f0-9]{16}-/, "");
  return { kind: "asset", id: asset.path, label, token: token(label), description: asset.path };
}
export function referenceChoices(data: EditorState): ChatReference[] {
  const annotations = data.messages.filter((entry) => entry.role === "comment").sort((a, b) => a.at.localeCompare(b.at));
  return [
    { kind: "agent", id: "clippy", label: "Clippy", token: "@clippy", description: "Your video editing agent" },
    { kind: "video", id: data.project.id, label: "Entire video", token: "@video", description: `${data.project.name} · ${time(data.preview.duration)}` },
    { kind: "brief", id: "brief", label: "Project brief", token: "@brief", description: `${data.brief?.text || "No brief yet"}\nProtected choices: ${(data.brief?.choices || []).map((choice) => choice.text).join("; ")}` },
    { kind: "brand", id: "brand", label: "Brand attributes", token: "@brand", description: data.brief?.brand || "No brand attributes yet" },
    ...(data.templates || []).map((template): ChatReference => ({ kind: "template", id: template.id, label: template.name, token: token(`template:${template.name}`), description: `${template.kind === "brand" ? "Brand" : "Brief"} template · ${template.text}` })),
    ...(data.preview.transcripts || []).map((quote): ChatReference => ({ kind: "transcript", id: quote.id, label: quote.text, token: token(`“${quote.text}” ${quote.start === null ? "" : time(quote.start)} ${quote.sceneName || quote.source}`), description: `${quote.sceneName || quote.source} · ${quote.start === null ? "Needs alignment" : time(quote.start) + "–" + time(quote.end || quote.start)}` })),
    ...(data.preview.assets || []).map(assetReference),
    ...annotations.map((entry): ChatReference => ({ ...commentReference(entry, annotations.find((parent) => parent.id === entry.replyTo)), kind: "annotation" })),
    ...data.checkpoints.map((version, index): ChatReference => ({ kind: "version", id: version.id, label: `v${data.checkpoints.length - index}`, token: `@v${data.checkpoints.length - index}`, description: version.label })),
    ...(data.preview.scenes || []).map((scene): ChatReference => ({ kind: "scene", id: scene.id, label: scene.name, token: token(`scene:${scene.name}`), description: `${time(scene.start)}–${time(scene.start + scene.duration)}` })),
    ...(data.preview.elements || []).map((element): ChatReference => ({ kind: "layer", id: element.id!, label: element.name, token: token(`layer:${element.name}`), description: `${data.layerNames?.items[layerKey(element)]?.name || layerLabels[getLayerType(element)]} · ${time(element.start)}–${time(element.start + element.duration)}` })),
  ];
}
