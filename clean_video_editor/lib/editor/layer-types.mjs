export const layerLabels = {
  audio: "Audio", image: "Images", video: "Video", subtitles: "Subtitles",
  text: "Text", effect: "Effects", graphic: "Graphics",
};

/** @param {{tag: string, name?: string, layerType?: keyof typeof layerLabels, subtitles?: boolean}} element */
export function getLayerType(element) {
  if (element.layerType) return element.layerType;
  if (element.tag === "audio") return "audio";
  if (element.tag === "video") return "video";
  if (element.tag === "img") return "image";
  if (element.subtitles) return "subtitles";
  if (["h1", "h2", "h3", "h4", "h5", "h6", "p", "span", "label"].includes(element.tag)) return "text";
  if (/zoom|focus|blur/i.test(element.name || "")) return "effect";
  return "graphic";
}

export function canPlaceInLayer(elements, element, track, targetType) {
  const type = getLayerType(element);
  if (targetType && targetType !== type) return false;
  const occupants = elements.filter((item) => item.track === track);
  return !occupants.length || occupants.some((item) => getLayerType(item) === type);
}

export function layerKey(element) { return `${element.track}:${getLayerType(element)}`; }

export function groupLayers(elements = []) {
  const groups = new Map();
  for (const element of elements) {
    const id = layerKey(element);
    if (!groups.has(id)) groups.set(id, { id, track: element.track, type: getLayerType(element), clips: [] });
    groups.get(id).clips.push(element);
  }
  return [...groups.values()].sort((a, b) => a.track - b.track || a.type.localeCompare(b.type));
}

export function validLayerName(name) { return typeof name === "string" && /^\p{L}{1,24}$/u.test(name); }
