import { profile } from "../profile.mjs";

export function normalizeRequest(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid video request.");
  const allowed = ["duration", "theme", "title", "focus", "instructions"];
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("Unsupported video setting.");
  const request = { duration: value.duration ?? profile.duration, theme: value.theme ?? profile.theme,
    title: value.title ?? "", focus: value.focus ?? "", instructions: value.instructions ?? "" };
  if (![30, 60].includes(request.duration)) throw new Error("Choose a duration of 30 or 60 seconds.");
  if (!["light", "dark"].includes(request.theme)) throw new Error("Choose a light or dark theme.");
  for (const [key, limit] of [["title", 64], ["focus", 400], ["instructions", 1600]]) {
    if (typeof request[key] !== "string" || request[key].length > limit || /[\u0000-\u0008]/.test(request[key])) throw new Error(`Invalid ${key}; maximum ${limit} characters.`);
    request[key] = request[key].trim();
  }
  return request;
}

export function requestProfile(request) {
  const value = normalizeRequest(request);
  return { ...profile, duration: value.duration, theme: value.theme };
}

export function videoTiming(duration = profile.duration) {
  if (![30, 60].includes(duration)) throw new Error("Unsupported video duration.");
  const scenes = duration === 30 ? 3 : 5;
  const sceneSeconds = (duration - 3 - 4) / scenes;
  return { scenes, sceneSeconds, voiceRoom: sceneSeconds - 0.8 - 0.35 };
}

export function parseVideoRequest(body) {
  let fence = null;
  const lines = [];
  for (const line of String(body ?? "").split("\n")) {
    const delimiter = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (delimiter) {
      if (!fence) fence = delimiter[1];
      else if (delimiter[1][0] === fence[0] && delimiter[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence || /^\s*>|^(?: {4}|\t)/.test(line)) continue;
    lines.push(line.replace(/(`+).*?\1/g, "").replace(/@cleantake(?:-pr)?\b/ig, ""));
  }
  const instructions = lines.join("\n").trim();
  const fields = {};
  for (const line of lines) {
    const match = line.match(/^\s*(duration|theme|title|focus)\s*:\s*(.+?)\s*$/i);
    if (match) fields[match[1].toLowerCase()] = match[2];
  }
  const duration = fields.duration ?? instructions.match(/\b(\d+)\s*(?:seconds?|secs?|s)\b/i)?.[1];
  const theme = fields.theme ?? instructions.match(/\b(dark|light)\s+theme\b/i)?.[1];
  const title = fields.title ?? instructions.match(/\btitle(?: it)?\s+["“]([^"”]+)["”]/i)?.[1];
  return normalizeRequest({ ...(duration ? { duration: /^\d+(?:\s*(?:seconds?|secs?|s))?$/i.test(duration) ? Number.parseInt(duration) : NaN } : {}),
    ...(theme ? { theme: theme.toLowerCase() } : {}), ...(title ? { title } : {}), ...(fields.focus ? { focus: fields.focus } : {}), instructions });
}
