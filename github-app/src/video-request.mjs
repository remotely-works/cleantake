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

const fixedSeconds = 3 + 4;
const voiceLead = 0.8;
const voiceTail = 0.35;

/** Return the accepted finished length for a requested duration: one sixth either way, at most 15 seconds. */
export function acceptedRange(duration) {
  const margin = Math.min(duration / 6, 15);
  return [duration - margin, duration + margin];
}

/**
 * Return the scene count and slot sizes for a requested duration. Every scene shares one slot:
 * `sceneSeconds` by default, growing to at most `maxSceneSeconds` so the film stays in `acceptedRange`.
 * `maxVoiceRoom` is the longest narration line that fits the largest slot.
 */
export function videoTiming(duration = profile.duration) {
  if (![30, 60].includes(duration)) throw new Error("Unsupported video duration.");
  const scenes = duration === 30 ? 3 : 5;
  const sceneSeconds = (duration - fixedSeconds) / scenes;
  const maxSceneSeconds = (acceptedRange(duration)[1] - fixedSeconds) / scenes;
  return { scenes, sceneSeconds, maxSceneSeconds, maxVoiceRoom: maxSceneSeconds - voiceLead - voiceTail };
}

/** Return the shared scene slot that holds the longest narration clip, never below the default slot. */
export function sceneSecondsFor(duration, clipDurations) {
  return Math.max(videoTiming(duration).sceneSeconds, voiceLead + Math.max(...clipDurations) + voiceTail);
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
