import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { get, list, ProductError, save } from "./repository";
import { postFeedback } from "./service";
import type { Asset, Feedback, MediaFile, ShareLink, Version } from "./types";

type StoredLink = ShareLink & {
  passwordHash: string | null;
  sessionKey: string;
};

function passwordHash(
  password: string,
  salt = randomBytes(16).toString("hex"),
) {
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

function matches(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function publicLink(link: StoredLink): ShareLink {
  return Object.fromEntries(
    Object.entries(link).filter(
      ([key]) => key !== "passwordHash" && key !== "sessionKey",
    ),
  ) as ShareLink;
}

function expiry(value: unknown) {
  if (!value) return null;
  const result = new Date(String(value));
  if (!Number.isFinite(result.getTime()))
    throw new ProductError("Choose a valid expiration date");
  return result.toISOString();
}

export async function createShare(input: Record<string, unknown>) {
  const asset = await get<Asset>("assets", String(input.assetId || ""));
  if (asset.deletedAt) throw new ProductError("Asset not found", 404);
  const versionId = input.versionId ? String(input.versionId) : null;
  if (versionId && !asset.versionIds.includes(versionId))
    throw new ProductError("Version does not belong to this asset");
  const password = String(input.password || "");
  const link: StoredLink = {
    id: randomBytes(24).toString("hex"),
    assetId: asset.id,
    name: String(input.name || "Review link").trim(),
    versionId,
    allowComments: input.allowComments !== false,
    allowDownload: input.allowDownload === true,
    expiresAt: expiry(input.expiresAt),
    revokedAt: null,
    passwordProtected: Boolean(password),
    passwordHash: password ? passwordHash(password) : null,
    sessionKey: randomBytes(32).toString("hex"),
    createdAt: new Date().toISOString(),
  };
  await save("shareLinks", link);
  return publicLink(link);
}

export async function updateShare(id: string, input: Record<string, unknown>) {
  const current = await get<StoredLink>("shareLinks", id);
  const asset = await get<Asset>("assets", current.assetId);
  const versionId =
    "versionId" in input
      ? input.versionId
        ? String(input.versionId)
        : null
      : current.versionId;
  if (versionId && !asset.versionIds.includes(versionId))
    throw new ProductError("Version does not belong to this asset");
  const link: StoredLink = {
    ...current,
    versionId,
    name:
      "name" in input
        ? String(input.name).trim() || current.name
        : current.name,
    allowComments:
      "allowComments" in input
        ? input.allowComments === true
        : current.allowComments,
    allowDownload:
      "allowDownload" in input
        ? input.allowDownload === true
        : current.allowDownload,
    expiresAt:
      "expiresAt" in input ? expiry(input.expiresAt) : current.expiresAt,
    revokedAt:
      input.revoked === true ? new Date().toISOString() : current.revokedAt,
  };
  if ("password" in input) {
    const password = String(input.password || "");
    link.passwordProtected = Boolean(password);
    link.passwordHash = password ? passwordHash(password) : null;
    link.sessionKey = randomBytes(32).toString("hex");
  }
  await save("shareLinks", link);
  return publicLink(link);
}

export async function activeShare(id: string) {
  const link = await get<StoredLink>("shareLinks", id);
  if (
    link.revokedAt ||
    (link.expiresAt && Date.parse(link.expiresAt) <= Date.now())
  )
    throw new ProductError("This review link has expired or been revoked", 410);
  const asset = await get<Asset>("assets", link.assetId);
  if (asset.deletedAt) throw new ProductError("Asset not available", 404);
  const version = await get<Version>(
    "versions",
    link.versionId || asset.versionIds[0],
  );
  if (
    version.deletedAt ||
    version.assetId !== asset.id ||
    !asset.versionIds.includes(version.id)
  )
    throw new ProductError("Version not available", 404);
  return { link, asset, version };
}

export const shareCookie = (id: string) => `flask_share_${id}`;

function signature(link: StoredLink, value: string) {
  return createHmac("sha256", link.sessionKey).update(value).digest("hex");
}

export function checkShareSession(link: StoredLink, request: Request) {
  if (!link.passwordHash) return;
  const cookie =
    request.headers
      .get("cookie")
      ?.split(";")
      .map((value) => value.trim())
      .find((value) => value.startsWith(shareCookie(link.id) + "="))
      ?.split("=")[1] || "";
  const [expires, hash] = cookie.split(".");
  if (
    !expires ||
    Number(expires) <= Date.now() ||
    !hash ||
    !matches(hash, signature(link, expires))
  )
    throw new ProductError("Enter the passphrase to view this review", 401);
}

export async function unlockShare(id: string, password: string) {
  const { link } = await activeShare(id);
  if (link.passwordHash) {
    const salt = link.passwordHash.split(":")[0];
    if (!matches(passwordHash(password, salt), link.passwordHash))
      throw new ProductError("Incorrect passphrase", 401);
  }
  const expires = String(
    Math.min(
      Date.now() + 8 * 3600_000,
      link.expiresAt ? Date.parse(link.expiresAt) : Infinity,
    ),
  );
  return `${expires}.${signature(link, expires)}`;
}

export async function sharedView(id: string, request: Request) {
  const { link, asset, version } = await activeShare(id);
  checkShareSession(link, request);
  const feedback = (await list<Feedback>("feedback")).filter(
    (value) => value.versionId === version.id,
  );
  const mediaUrl = (slot: string) =>
    `/api/shares/${id}/media?slot=${encodeURIComponent(slot)}`;
  const media = (file: MediaFile, slot: string) => ({
    name: file.name,
    mime: file.mime,
    url: mediaUrl(slot),
  });
  return {
    link: publicLink(link),
    assetName: asset.name,
    version: {
      id: version.id,
      name: version.name,
      duration: version.duration,
      status: version.status,
      review: version.review?.status,
      file: media(version.proxyFile || version.file, "playback"),
      waveform: version.audioWaveform ? mediaUrl("waveform") : undefined,
    },
    feedback: feedback.map((value) => ({
      id: value.id,
      body: value.body,
      timestamp: value.timestamp,
      endTimestamp: value.endTimestamp,
      replyTo: value.replyTo,
      createdAt: value.createdAt,
      author: value.authorId.startsWith("guest:")
        ? value.authorId.slice(6)
        : "Team",
      recording: value.recording
        ? media(value.recording, `recording:${value.id}`)
        : undefined,
      attachments: value.attachments.map((file, index) =>
        media(file, `attachment:${value.id}:${index}`),
      ),
    })),
  };
}

export async function sharedMedia(id: string, request: Request) {
  const { link, version } = await activeShare(id);
  checkShareSession(link, request);
  const url = new URL(request.url);
  if (url.searchParams.has("download") && !link.allowDownload)
    throw new ProductError("Downloads are disabled for this link", 403);
  const slot = url.searchParams.get("slot") || "playback";
  let file: MediaFile | undefined;
  if (slot === "playback") file = version.proxyFile || version.file;
  else if (slot === "original" && link.allowDownload) file = version.file;
  else if (slot === "waveform") file = version.audioWaveform;
  else {
    const [kind, feedbackId, index] = slot.split(":");
    const feedback = await get<Feedback>("feedback", feedbackId || "");
    if (feedback.versionId === version.id)
      file =
        kind === "recording"
          ? feedback.recording
          : kind === "attachment"
            ? feedback.attachments[Number(index)]
            : undefined;
  }
  if (!file) throw new ProductError("Media not available", 404);
  if (file.mime === "video/youtube")
    throw new ProductError("Embedded sources cannot be proxied", 422);
  return file;
}

export async function sharedFeedback(
  id: string,
  request: Request,
  input: Record<string, unknown>,
) {
  const { link, version } = await activeShare(id);
  checkShareSession(link, request);
  if (!link.allowComments)
    throw new ProductError("Comments are disabled for this link", 403);
  const name =
    String(input.name || "Guest")
      .trim()
      .slice(0, 80) || "Guest";
  const timestamp = Number(input.timestamp ?? 0);
  const endTimestamp =
    input.endTimestamp === undefined ? undefined : Number(input.endTimestamp);
  if (
    !Number.isFinite(timestamp) ||
    timestamp < 0 ||
    timestamp > version.duration ||
    (endTimestamp !== undefined &&
      (!Number.isFinite(endTimestamp) ||
        endTimestamp < timestamp ||
        endTimestamp > version.duration))
  )
    throw new ProductError("Choose a valid feedback range");
  return postFeedback({
    versionId: version.id,
    body: String(input.body || "").slice(0, 20000),
    timestamp,
    endTimestamp,
    replyTo: input.replyTo ? String(input.replyTo) : null,
    authorId: `guest:${name}`,
  });
}
