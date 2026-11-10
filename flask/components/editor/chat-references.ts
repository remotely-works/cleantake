import type { ChatReference, EditorState } from "./types";

export const referenceNames = { asset: "Assets", annotation: "Annotations", version: "Versions", scene: "Scenes", layer: "Layers", transcript: "Transcript", agent: "Agent" };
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
    ...(data.transcripts || []).map((quote): ChatReference => ({ kind: "transcript", id: quote.id, label: quote.text, token: token(`“${quote.text}” ${quote.start === null ? "" : time(quote.start)} ${quote.sceneName || quote.source}`), description: `${quote.sceneName || quote.source} · ${quote.start === null ? "Needs alignment" : time(quote.start) + "–" + time(quote.end || quote.start)}` })),
    ...data.assets.map(assetReference),
    ...annotations.map((entry, index): ChatReference => ({ kind: "annotation", id: entry.id, label: entry.text?.slice(0, 80) || "Recorded annotation", token: `@annotation-${index + 1}`, description: `Annotation ${index + 1} · ${time(entry.selection?.time)}${entry.strokes?.length ? " · Drawing" : ""}` })),
    ...data.checkpoints.map((version, index): ChatReference => ({ kind: "version", id: version.id, label: `v${data.checkpoints.length - index}`, token: `@v${data.checkpoints.length - index}`, description: version.label })),
    ...(data.preview.scenes || []).map((scene): ChatReference => ({ kind: "scene", id: scene.id, label: scene.name, token: token(`scene:${scene.name}`), description: `${time(scene.start)}–${time(scene.start + scene.duration)}` })),
    ...(data.preview.elements || []).map((element): ChatReference => ({ kind: "layer", id: element.id!, label: element.name, token: token(`layer:${element.name}`), description: `Layer ${element.track + 1} · ${time(element.start)}–${time(element.start + element.duration)}` })),
  ];
}
