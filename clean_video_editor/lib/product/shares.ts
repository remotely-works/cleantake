import { get, list, ProductError } from "./repository";
import { postFeedback } from "./service";
import type { Asset, Feedback, MediaFile, Version } from "./types";
import { activeShare as activeProjectShare, saveShare, publicShare, checkShareSession, shareCookie, unlockShare as unlockProjectShare } from "../editor/shares.mjs";
import { openMediaProject } from "./media-projects";
export { shareCookie, checkShareSession };
const publicLink = publicShare;
export async function createShare(input: Record<string, unknown>) {
  const asset = await get<Asset>("assets", String(input.assetId || ""));
  const project = await openMediaProject(asset.id);
  if (!project) throw new ProductError("Media project is unavailable");
  const versionId = input.versionId ? String(input.versionId) : null;
  if (versionId && !asset.versionIds.includes(versionId)) throw new ProductError("Version does not belong to this asset");
  return publicShare(await saveShare(project, { assetId: asset.id, versionId, checkpointId: versionId ? project.mediaVersions[versionId].checkpointId : null, name: String(input.name || "Review link"), access: input.allowComments === false ? "view" : "comment", allowComments: input.allowComments !== false, allowDownload: input.allowDownload === true, password: input.password || "", expiresAt: input.expiresAt || null }));
}
export async function updateShare(id: string, input: Record<string, unknown>) {
  const { project, link } = await activeProjectShare(id);
  const versionId = "versionId" in input ? input.versionId : link.versionId;
  if (versionId && !project.mediaVersions[versionId as string]) throw new ProductError("Version does not belong to this asset");
  return publicShare(await saveShare(project, { ...link, ...input, id, versionId, checkpointId: versionId ? project.mediaVersions[versionId as string].checkpointId : null, ...("allowComments" in input ? { access: input.allowComments ? "comment" : "view" } : {}), ...(input.revoked ? { revokedAt: new Date().toISOString() } : {}) }));
}
export async function activeShare(id: string) {
  const { link } = await activeProjectShare(id);
  const asset = await get<Asset>("assets", link.assetId);
  if (asset.deletedAt) throw new ProductError("Asset not available", 404);
  const version = await get<Version>("versions", link.versionId || asset.versionIds[0]);
  if (version.deletedAt || version.assetId !== asset.id || !asset.versionIds.includes(version.id)) throw new ProductError("Version not available", 404);
  return { link, asset, version };
}
export async function unlockShare(id: string, password: string) {
  return unlockProjectShare((await activeShare(id)).link, password);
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
