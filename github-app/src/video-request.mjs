import { captureRoles, captureURL, readCaptureLines } from "./captures.mjs";
import { setupDemo } from './product-demo.mjs';
import { profile } from "../profile.mjs";

export function normalizeRequest(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid video request.");
  const allowed = ["duration", "theme", "title", "focus", "instructions", "captures"];
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("Unsupported video setting.");
  const request = { duration: value.duration ?? null, theme: value.theme ?? null,
    title: value.title ?? "", focus: value.focus ?? "", instructions: value.instructions ?? "" };
  if (request.duration !== null && !(Number.isFinite(request.duration) && request.duration > 0)) throw new Error("Duration must be a positive number of seconds.");
  if (request.theme !== null && !["light", "dark"].includes(request.theme)) throw new Error("Choose a light or dark theme.");
  for (const [key, limit] of [["title", 64], ["focus", 400], ["instructions", 1600]]) {
    if (typeof request[key] !== "string" || request[key].length > limit || /[\u0000-\u0008]/.test(request[key])) throw new Error(`Invalid ${key}; maximum ${limit} characters.`);
    request[key] = request[key].trim();
  }
  if (value.captures !== undefined) {
    if (!value.captures || typeof value.captures !== "object" || Array.isArray(value.captures)
      || Object.keys(value.captures).some(role => !captureRoles.includes(role))) throw new Error("Invalid screenshot roles.");
    const entries = captureRoles.filter(role => Object.hasOwn(value.captures, role));
    if (entries.length) request.captures = Object.fromEntries(entries.map(role => [role, role === 'demo' && value.captures[role] === setupDemo ? setupDemo : captureURL(value.captures[role]).href]));
  }
  return request;
}

export function requestProfile(request) {
  const value = normalizeRequest(request);
  return { ...profile, duration: value.duration, theme: value.theme ?? profile.theme };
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
  const { captures, prose } = readCaptureLines(lines);
  const instructions = prose.join("\n").trim();
  const fields = {};
  for (const line of prose) {
    const match = line.match(/^\s*(duration|theme|title|focus)\s*:\s*(.+?)\s*$/i);
    if (match) fields[match[1].toLowerCase()] = match[2];
  }
  const target = fields.duration ?? instructions.match(/\b(?:make (?:it|the video)|aim for|target(?: length)?(?: of)?)\s+(\d+(?:\.\d+)?\s*(?:seconds?|secs?|s|minutes?|mins?|m))\b/i)?.[1];
  let duration = null;
  if (target && !/^(?:auto|automatic)$/i.test(target)) {
    const match = target.match(/^(\d+(?:\.\d+)?)\s*(s|sec(?:ond)?s?|m|min(?:ute)?s?)?$/i);
    if (!match) throw new Error("Specify a duration in seconds or minutes, or use auto.");
    duration = Number(match[1]) * (/^m/i.test(match[2] ?? "") ? 60 : 1);
  }
  const theme = fields.theme ?? instructions.match(/\b(dark|light)\s+theme\b/i)?.[1];
  const title = fields.title ?? instructions.match(/\btitle(?: it)?\s+["“]([^"”]+)["”]/i)?.[1];
  return normalizeRequest({ duration, captures,
    ...(theme ? { theme: theme.toLowerCase() } : {}), ...(title ? { title } : {}), ...(fields.focus ? { focus: fields.focus } : {}), instructions });
}
