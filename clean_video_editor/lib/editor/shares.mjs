import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { atomic, getProject, listProjects, json, meta, root, now } from "./storage.mjs";
const same = (a, b) => { const left = Buffer.from(a), right = Buffer.from(b); return left.length === right.length && timingSafeEqual(left, right); };
export const shareCookie = (id) => `flask_share_${id}`;
export const publicShare = (link) => ({ ...Object.fromEntries(Object.entries(link).filter(([key]) => key !== "passwordHash" && key !== "sessionKey")), passwordProtected: Boolean(link.passwordHash) });
export async function saveShare(project, input) {
  const links = await json(meta(project, "shares.json"), []);
  const previous = links.find((link) => link.id === input.id);
  const id = input.id || randomBytes(24).toString("hex");
  const link = { id, checkpointId: null, access: "comment", allowDownload: false, expiresAt: null, revokedAt: null, passwordHash: null, sessionKey: randomBytes(32).toString("hex"), createdAt: now(), ...previous, ...input };
  delete link.password;
  if ("password" in input) {
    link.passwordHash = input.password ? `${id}:${scryptSync(String(input.password), id, 32).toString("hex")}` : null;
    link.sessionKey = randomBytes(32).toString("hex");
  }
  if (input.expiresAt) {
    const expires = new Date(input.expiresAt);
    if (!Number.isFinite(expires.getTime())) throw new Error("Choose a valid expiration date");
    link.expiresAt = expires.toISOString();
  }
  await atomic(meta(project, "shares.json"), [...links.filter((item) => item.id !== id), link]);
  await atomic(path.join(root, ".flask-editor/share-" + id + ".json"), { projectId: project.id });
  return link;
}
export async function activeShare(id) {
  if (!/^[a-f0-9]{48}$/.test(id)) throw Object.assign(new Error("Link not found"), { status: 404 });
  const record = await json(path.join(root, ".flask-editor/share-" + id + ".json"));
  if (!record) throw Object.assign(new Error("Link not found"), { status: 404 });
  const project = await getProject(record.projectId);
  const link = (await json(meta(project, "shares.json"), [])).find((item) => item.id === id);
  if (!link || link.revoked || link.revokedAt || link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) throw Object.assign(new Error("Link expired or revoked"), { status: 410 });
  return { project, link };
}
export function checkShareSession(link, request) {
  if (!link.passwordHash) return;
  const cookies = new Map((request.headers.get("cookie") || "").split(";").map((item) => item.trim().split("=")));
  if (!link.sessionKey && same(cookies.get(`share_${link.id}`) || "", createHash("sha256").update(link.id + link.passwordHash).digest("hex"))) return;
  const [expires, signature] = (cookies.get(shareCookie(link.id)) || "").split(".");
  if (!expires || Number(expires) <= Date.now() || !signature || !same(signature, createHmac("sha256", link.sessionKey || link.passwordHash).update(expires).digest("hex"))) throw Object.assign(new Error("Enter the passphrase"), { status: 401 });
}
export function unlockShare(link, password) {
  const [salt, expected] = link.passwordHash?.includes(":") ? link.passwordHash.split(":") : [link.id, link.passwordHash];
  if (expected && !same(scryptSync(String(password), salt, 32).toString("hex"), expected)) throw Object.assign(new Error("Incorrect passphrase"), { status: 401 });
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  return expires + "." + createHmac("sha256", link.sessionKey || link.passwordHash || link.id).update(expires).digest("hex");
}

export async function projectShares(rows = []) {
  const result = new Map(rows.map((row) => [row.id, row]));
  for (const project of await listProjects()) for (const link of await json(meta(project, "shares.json"), [])) result.set(link.id, link);
  return [...result.values()];
}
