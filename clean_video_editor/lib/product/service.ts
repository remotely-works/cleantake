import { openMediaProject } from "./media-projects";
import type { UploadedPart } from "./local-media";
import { mediaEngineUrl } from "./config";
import { inspectVideoFile } from "./media-metadata";
import { feedbackNotices } from "./workflow";
import {
  bucket,
  get,
  list,
  remove,
  save,
  saveAll,
  state,
  ProductError,
  type RecordKind,
} from "./repository";
import {
  identifier,
  type Activity,
  type Asset,
  type Feedback,
  type Folder,
  type Label,
  type MediaFile,
  type Member,
  type Team,
  type Version,
} from "./types";

const now = () => new Date().toISOString();
const activity = (
  event: Omit<Activity, "id" | "createdAt" | "authorId">,
): Activity => ({
  ...event,
  id: identifier(),
  createdAt: now(),
  authorId: "john",
});
const title = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;
const active = <T extends { deletedAt?: string }>(values: T[]) =>
  values.filter((value) => !value.deletedAt);

export async function createFolder(input: {
  name?: string;
  parentId?: string | null;
}) {
  if (input.parentId) await get("folders", input.parentId);
  const team = (await state()).team;
  const folder: Folder = {
    id: identifier(),
    name: title(input.name, "New Folder"),
    parentId: input.parentId || null,
    createdAt: now(),
    permissions: { ...team.defaultPermissions },
  };
  await saveAll([
    { kind: "folders", value: folder },
    {
      kind: "activity",
      value: activity({ type: "folder", folderId: folder.id }),
    },
  ]);
  return folder;
}
export async function updateFolder(id: string, input: Partial<Folder>) {
  const folder = await get<Folder>("folders", id);
  if (input.parentId) {
    const folders = await list<Folder>("folders");
    let cursor: string | null = input.parentId;
    const visited = new Set<string>();
    while (cursor) {
      if (cursor === id || visited.has(cursor))
        throw new ProductError("A folder cannot contain itself");
      visited.add(cursor);
      const parent: Folder | undefined = folders.find(
        (value) => value.id === cursor,
      );
      if (!parent) throw new ProductError("Destination folder not found", 404);
      cursor = parent.parentId;
    }
  }
  const next = {
    ...folder,
    ...input,
    id,
    name: title(input.name, folder.name),
    permissions: { ...folder.permissions, ...input.permissions },
  };
  await save("folders", next);
  return next;
}
export async function createAsset(input: {
  name?: string;
  folderId?: string | null;
  versionOf?: string;
  file: MediaFile;
  thumbnail?: string;
  duration?: number;
  width?: number;
  height?: number;
  status?: Version["status"];
  sourceUrl?: string;
}) {
  if (input.folderId) await get("folders", input.folderId);
  const team = (await state()).team;
  const asset: Asset = input.versionOf
    ? await get<Asset>("assets", input.versionOf)
    : {
        id: identifier(),
        name: title(input.name, input.file.name.replace(/\.[^.]+$/, "")),
        folderId: input.folderId || null,
        versionIds: [],
        createdAt: now(),
        updatedAt: now(),
        permissions: { ...team.defaultPermissions },
      };
  if (asset.deletedAt)
    throw new ProductError("This asset has been deleted", 404);
  const version: Version = {
    id: identifier(),
    assetId: asset.id,
    name: title(input.name, input.file.name.replace(/\.[^.]+$/, "")),
    file: input.file,
    thumbnail: input.thumbnail || "",
    duration: Number(input.duration) || 0,
    width: Number(input.width) || 0,
    height: Number(input.height) || 0,
    ...(input.status === "uploading" ? {} : await inspectVideoFile(input.file)),
    notes: "",
    createdAt: now(),
    status: input.status || "ready",
    sourceUrl: input.sourceUrl,
  };
  asset.versionIds = [version.id, ...asset.versionIds];
  asset.updatedAt = now();
  await saveAll([
    { kind: "assets", value: asset },
    { kind: "versions", value: version },
    {
      kind: "activity",
      value: activity({
        type: input.versionOf ? "version" : "uploaded",
        assetId: asset.id,
        versionId: version.id,
      }),
    },
  ]);
  if (version.status === "ready") await openMediaProject(asset.id);
  return { asset, version };
}
export async function updateAsset(id: string, input: Partial<Asset>) {
  const asset = await get<Asset>("assets", id);
  if (input.folderId) await get("folders", input.folderId);
  if (
    input.versionIds &&
    (new Set(input.versionIds).size !== asset.versionIds.length ||
      input.versionIds.length !== asset.versionIds.length ||
      input.versionIds.some((value) => !asset.versionIds.includes(value)))
  )
    throw new ProductError(
      "The order must contain every existing version exactly once",
    );
  const next = {
    ...asset,
    ...input,
    id,
    name: title(input.name, asset.name),
    permissions: { ...asset.permissions, ...input.permissions },
    updatedAt: now(),
  };
  await save("assets", next);
  return next;
}
export async function updateVersion(id: string, input: Partial<Version>) {
  if ("review" in input)
    throw new ProductError("Formal review approvals are retired. Use feedback and project history.");
  const version = await get<Version>("versions", id);
  if (
    version.status === "ready" &&
    (input.status === "uploading" ||
      (input.file &&
        (input.file.key !== version.file.key ||
          input.file.url !== version.file.url)))
  )
    throw new ProductError(
      "Upload a new version to replace reviewed media",
      409,
    );
  if (
    input.workingFile &&
    version.workingFile &&
    input.workingFile.key !== version.workingFile.key
  )
    throw new ProductError(
      "Working files are already attached to this version",
    );
  const next = { ...version, ...input, id, assetId: version.assetId };
  await save("versions", next);
  if (next.status === "ready") await openMediaProject(next.assetId);
  return next;
}
export async function postFeedback(
  input: Partial<Feedback> & { versionId: string },
) {
  const version = await get<Version>("versions", input.versionId);
  let parent: Feedback | undefined;
  if (input.replyTo) {
    parent = await get<Feedback>("feedback", input.replyTo);
    if (parent.versionId !== version.id || parent.replyTo)
      throw new ProductError(
        "Replies must belong to a top-level comment on this version",
      );
  }
  if (
    !input.body?.trim() &&
    !input.recording &&
    !input.strokes?.length &&
    !input.attachments?.length
  )
    throw new ProductError("Add a comment, recording, attachment or drawing");
  const feedback: Feedback = {
    id: identifier(),
    versionId: version.id,
    body: input.body?.trim() || "",
    postedByAgent: !!input.postedByAgent,
    reviewMoments: input.reviewMoments,
    transcript: input.transcript || "",
    anchor:
      parent?.anchor ||
      input.anchor ||
      (version.file.mime.startsWith("image/")
        ? "image"
        : input.endTimestamp !== undefined
          ? "range"
          : "time"),
    segments: input.segments,
    timestamp: parent?.timestamp ?? Math.max(0, Number(input.timestamp) || 0),
    endTimestamp: parent?.endTimestamp ?? input.endTimestamp,
    tags: parent ? [] : input.tags || [],
    replyTo: input.replyTo || null,
    strokes: input.strokes || [],
    recording: input.recording,
    visuals: input.visuals,
    waveform: input.waveform,
    recordingDuration: input.recordingDuration,
    attachments: input.attachments || [],
    createdAt: now(),
    updatedAt: now(),
    authorId: input.authorId || "john",
  };
  await saveAll([
    { kind: "feedback", value: feedback },
    ...(await feedbackNotices(feedback, parent)).map((value) => ({
      kind: "inbox" as const,
      value,
    })),
    {
      kind: "activity",
      value: activity({
        type: input.replyTo ? "reply" : "feedback",
        assetId: version.assetId,
        versionId: version.id,
        feedbackId: feedback.id,
      }),
    },
  ]);
  return feedback;
}
export async function updateFeedback(id: string, input: Partial<Feedback>) {
  const feedback = await get<Feedback>("feedback", id);
  const next = {
    ...feedback,
    ...input,
    id,
    versionId: feedback.versionId,
    updatedAt: now(),
  };
  if (input.timestamp !== undefined)
    next.timestamp = Math.max(0, Number(input.timestamp) || 0);
  await save("feedback", next);
  return next;
}
export async function deleteFeedback(id: string) {
  await get("feedback", id);
  const replies = (await list<Feedback>("feedback")).filter(
    (value) => value.replyTo === id,
  );
  await Promise.all([
    ...replies.map((value) => remove("feedback", value.id)),
    remove("feedback", id),
  ]);
  return { deleted: id };
}
export async function mergeVersions(targetId: string, sourceIds: string[]) {
  const target = await get<Asset>("assets", targetId);
  const updates: {
    kind: RecordKind;
    value: { id: string; [key: string]: unknown };
  }[] = [];
  const newIds: string[] = [];
  for (const id of new Set(sourceIds)) {
    if (id === targetId) continue;
    const source = await get<Asset>("assets", id);
    for (const versionId of source.versionIds) {
      const version = await get<Version>("versions", versionId);
      newIds.push(version.id);
      updates.push({
        kind: "versions",
        value: { ...version, assetId: targetId },
      });
    }
    updates.push({
      kind: "assets",
      value: { ...source, deletedAt: now(), versionIds: [] },
    });
  }
  updates.push({
    kind: "assets",
    value: {
      ...target,
      versionIds: [...newIds, ...target.versionIds],
      updatedAt: now(),
    },
  });
  await saveAll(updates);
  await openMediaProject(targetId);
  return get<Asset>("assets", targetId);
}
export async function splitVersion(versionId: string) {
  const version = await get<Version>("versions", versionId);
  const source = await get<Asset>("assets", version.assetId);
  if (source.versionIds.length < 2)
    throw new ProductError("The only version is already its own asset");
  const asset: Asset = {
    ...source,
    id: identifier(),
    name: version.name,
    versionIds: [versionId],
    createdAt: now(),
    updatedAt: now(),
  };
  await saveAll([
    {
      kind: "assets",
      value: {
        ...source,
        versionIds: source.versionIds.filter((id) => id !== versionId),
      },
    },
    { kind: "assets", value: asset },
    { kind: "versions", value: { ...version, assetId: asset.id } },
  ]);
  await openMediaProject(asset.id);
  return asset;
}
export async function createLabel(input: Partial<Label>) {
  const labels = await list<Label>("labels");
  const name = title(input.name, "New Label");
  const existing = labels.find(
    (value) => value.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) return existing;
  const label: Label = {
    id: identifier(),
    name,
    color: input.color || "#9bb5ef",
    category: input.category || "General",
    order: labels.length,
  };
  await save("labels", label);
  return label;
}
export async function updateLabel(id: string, input: Partial<Label>) {
  const label = await get<Label>("labels", id);
  const next = { ...label, ...input, id, name: title(input.name, label.name) };
  await save("labels", next);
  return next;
}
export async function deleteLabel(id: string) {
  const feedback = (await list<Feedback>("feedback")).filter((value) =>
    value.tags.includes(id),
  );
  await saveAll(
    feedback.map((value) => ({
      kind: "feedback",
      value: { ...value, tags: value.tags.filter((tag) => tag !== id) },
    })),
  );
  await remove("labels", id);
  return { deleted: id };
}
export async function updateTeam(input: Partial<Team>) {
  const team = await get<Team>("team", "team");
  const next = {
    ...team,
    ...input,
    id: "team",
    name: title(input.name, team.name),
  };
  await save("team", next);
  if (input.profileName) {
    const user = await get<Member>("members", "john");
    await save("members", { ...user, name: input.profileName });
  }
  return next;
}
export async function saveMember(input: Partial<Member>) {
  const member: Member = {
    id: input.id || identifier(),
    name: title(input.name, "Reviewer"),
    email: input.email || "",
    role: input.role || "Reviewer",
    color: input.color || "#b09acf",
    avatar: input.avatar,
  };
  await save("members", member);
  return member;
}
export async function uploadFile(
  file: File | Blob,
  name: string,
  mime = file.type,
): Promise<MediaFile> {
  const key = `${identifier()}/${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  await bucket().put(key, file.stream(), {
    httpMetadata: {
      contentType: mime || "application/octet-stream",
      contentDisposition: `inline; filename="${name.replace(/["\r\n]/g, "")}"`,
    },
  });
  const descriptor: MediaFile = {
    key,
    name,
    mime: mime || "application/octet-stream",
    size: file.size,
    url: `/api/media/${key}`,
  };
  await save("files", { id: key, ...descriptor });
  return descriptor;
}
export async function importUrl(
  input: {
    url: string;
    name?: string;
    folderId?: string;
    versionOf?: string;
  },
  origin?: string,
) {
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    throw new ProductError("Enter a valid public URL");
  }
  if (!["https:", "http:"].includes(url.protocol))
    throw new ProductError("Only public HTTP video URLs are supported");
  if (
    /^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[::1\])/.test(url.hostname)
  )
    throw new ProductError("Use a public video URL");
  const youtube = /(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname);
  const engine = mediaEngineUrl;
  if (youtube) {
    if (!engine || !origin) throw new ProductError("Native video import is unavailable", 503);
    const created = await createAsset({
      ...input,
      sourceUrl: url.toString(),
      file: {
        key: "",
        name: input.name || "YouTube video",
        url: url.toString(),
        mime: "video/youtube",
        size: 0,
      },
      thumbnail: "",
      width: 1920,
      height: 1080,
      name: input.name || "YouTube video",
    });
    return { ...created, version: await processVersion(created.version.id, origin, engine) };
  }
  if (url.hostname === "drive.google.com") {
    const id =
      url.pathname.match(/\/d\/([^/]+)/)?.[1] || url.searchParams.get("id");
    if (id)
      url = new URL(
        `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`,
      );
  }
  const response = await fetch(url, {
    headers: { "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
  });
  if (!response.ok)
    throw new ProductError(
      `Import failed (${response.status}); the file must be publicly accessible`,
    );
  const mime = response.headers.get("content-type") || "video/mp4";
  if (mime.includes("text/html"))
    throw new ProductError(
      "This link returned a web page. Use a direct public media download link.",
    );
  const name =
    input.name ||
    decodeURIComponent(url.pathname.split("/").pop() || "Imported video.mp4");
  const file = await storeResponse(response, name, mime);
  const created = await createAsset({
    ...input,
    file,
    name,
    sourceUrl: input.url,
  });
  if (mime.startsWith("video/") && engine && origin) {
    const version = await processVersion(created.version.id, origin, engine);
    return { ...created, version };
  }
  return created;
}
export async function contents(folderId?: string, assetId?: string) {
  const data = await state();
  if (assetId) {
    const asset = data.assets.find(
      (value) => value.id === assetId && !value.deletedAt,
    );
    if (!asset) throw new ProductError("Asset not found", 404);
    return {
      asset,
      versions: asset.versionIds.map((id) =>
        data.versions.find((value) => value.id === id),
      ),
    };
  }
  return {
    folders: active(data.folders).filter(
      (value) => value.parentId === (folderId || null),
    ),
    assets: active(data.assets).filter(
      (value) => value.folderId === (folderId || null),
    ),
  };
}

type Transfer = {
  id: string;
  key: string;
  uploadId: string;
  parts: UploadedPart[];
  file: MediaFile;
  assetId?: string;
  versionId?: string;
  complete: boolean;
};
export async function startTransfer(input: {
  attachment?: boolean;
  name: string;
  size: number;
  mime: string;
  folderId?: string;
  versionOf?: string;
  thumbnail?: string;
  duration?: number;
  width?: number;
  height?: number;
}) {
  const key = `${identifier()}/${input.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const file: MediaFile = {
    key,
    name: input.name,
    mime: input.mime || "application/octet-stream",
    size: input.size,
    url: `/api/media/${key}`,
  };
  const multipart = await bucket().createMultipartUpload(key, {
    httpMetadata: {
      contentType: file.mime,
      contentDisposition: `inline; filename="${file.name.replace(/["\r\n]/g, "")}"`,
    },
  });
  const created = input.attachment
    ? null
    : await createAsset({
        ...input,
        file,
        name: input.name.replace(/\.[^.]+$/, ""),
        status: "uploading",
      });
  const transfer: Transfer = {
    id: identifier(),
    key,
    uploadId: multipart.uploadId,
    parts: [],
    file,
    assetId: created?.asset.id,
    versionId: created?.version.id,
    complete: false,
  };
  await save("files", transfer);
  return { ...transfer, asset: created?.asset, version: created?.version };
}
export async function transferStatus(id: string) {
  return get<Transfer>("files", id);
}
export async function transferPart(
  id: string,
  partNumber: number,
  request: Request,
) {
  const transfer = await get<Transfer>("files", id);
  if (transfer.complete) throw new ProductError("Upload already completed");
  if (!Number.isInteger(partNumber) || partNumber < 1)
    throw new ProductError("Invalid part number");
  const multipart = bucket().resumeMultipartUpload(
    transfer.key,
    transfer.uploadId,
  );
  const part = await multipart.uploadPart(
    partNumber,
    await request.arrayBuffer(),
  );
  const next = {
    ...transfer,
    parts: [
      ...transfer.parts.filter((value) => value.partNumber !== partNumber),
      part,
    ].sort((a, b) => a.partNumber - b.partNumber),
  };
  await save("files", next);
  return part;
}
export async function finishTransfer(id: string) {
  const transfer = await get<Transfer>("files", id);
  if (!transfer.complete) {
    const multipart = bucket().resumeMultipartUpload(
      transfer.key,
      transfer.uploadId,
    );
    await multipart.complete(transfer.parts);
    await save("files", { ...transfer, complete: true });
  }
  await save("files", { id: transfer.file.key, ...transfer.file });
  if (!transfer.versionId || !transfer.assetId) return { file: transfer.file };
  const version = await updateVersion(transfer.versionId, {
    ...(await inspectVideoFile(transfer.file)),
    status: "ready",
  });
  return {
    file: transfer.file,
    asset: await get<Asset>("assets", transfer.assetId),
    version,
  };
}
export async function cancelTransfer(id: string) {
  const transfer = await get<Transfer>("files", id);
  if (!transfer.complete)
    await bucket()
      .resumeMultipartUpload(transfer.key, transfer.uploadId)
      .abort();
  if (transfer.versionId)
    await updateVersion(transfer.versionId, { status: "failed" });
  await remove("files", id);
  return { canceled: true };
}

export async function processVersion(
  id: string,
  origin: string,
  engine: string,
) {
  const version = await get<Version>("versions", id);
  if (!version.file.mime.startsWith("video/")) return version;
  const response = await fetch(
    engine +
      (version.file.mime === "video/youtube"
        ? "/import-youtube"
        : "/transcode"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: new URL(version.file.url, origin).href }),
    },
  );
  if (!response.ok) {
    const error = await response.text();
    throw new ProductError("Video processing failed: " + error, 502);
  }
  const metadata = JSON.parse(
    response.headers.get("x-media-metadata") || "{}",
  ) as {
    duration?: number;
    width?: number;
    height?: number;
  };
  const proxy = await storeResponse(
    response,
    version.file.name.replace(/\.[^.]+$/, "") + "-web.mp4",
    "video/mp4",
  );
  return updateVersion(id, {
    proxyFile: proxy,
    duration: metadata.duration || version.duration,
    width: metadata.width || version.width,
    height: metadata.height || version.height,
  });
}

export async function deleteFolder(id: string) {
  const folders = await list<Folder>("folders");
  if (!folders.some((folder) => folder.id === id))
    throw new ProductError("Folder not found", 404);
  const deleted = new Set([id]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const folder of folders)
      if (
        folder.parentId &&
        deleted.has(folder.parentId) &&
        !deleted.has(folder.id)
      ) {
        deleted.add(folder.id);
        expanded = true;
      }
  }
  const deletedAt = now();
  const assets = await list<Asset>("assets");
  await saveAll([
    ...folders
      .filter((folder) => deleted.has(folder.id))
      .map((value) => ({
        kind: "folders" as const,
        value: { ...value, deletedAt },
      })),
    ...assets
      .filter((asset) => asset.folderId && deleted.has(asset.folderId))
      .map((value) => ({
        kind: "assets" as const,
        value: { ...value, deletedAt },
      })),
  ]);
  return { deleted: [...deleted] };
}

export async function deleteVersion(id: string) {
  const version = await get<Version>("versions", id);
  const asset = await get<Asset>("assets", version.assetId);
  const versionIds = asset.versionIds.filter((value) => value !== id);
  const deletedAt = now();
  await saveAll([
    { kind: "versions", value: { ...version, deletedAt } },
    {
      kind: "assets",
      value: {
        ...asset,
        versionIds,
        ...(!versionIds.length ? { deletedAt } : {}),
        updatedAt: now(),
      },
    },
  ]);
  return { deleted: id };
}
export async function moveVersions(targetId: string, versionIds: string[]) {
  const target = await get<Asset>("assets", targetId);
  const updates: {
    kind: RecordKind;
    value: { id: string; [key: string]: unknown };
  }[] = [];
  const added: string[] = [];
  const sources = new Map<string, Asset>();
  for (const id of new Set(versionIds)) {
    if (target.versionIds.includes(id)) continue;
    const version = await get<Version>("versions", id);
    let source = sources.get(version.assetId);
    if (!source) {
      source = await get<Asset>("assets", version.assetId);
      sources.set(source.id, source);
    }
    source.versionIds = source.versionIds.filter((value) => value !== id);
    updates.push({
      kind: "versions",
      value: { ...version, assetId: targetId },
    });
    added.push(id);
  }
  for (const source of sources.values())
    updates.push({
      kind: "assets",
      value: {
        ...source,
        ...(!source.versionIds.length ? { deletedAt: now() } : {}),
        updatedAt: now(),
      },
    });
  updates.push({
    kind: "assets",
    value: {
      ...target,
      versionIds: [...added, ...target.versionIds],
      updatedAt: now(),
    },
  });
  await saveAll(updates);
  await openMediaProject(targetId);
  return get<Asset>("assets", targetId);
}

export async function storeResponse(
  response: Response,
  name: string,
  mime?: string,
): Promise<MediaFile> {
  if (!response.body) throw new ProductError("The media response has no body");
  const key = `${identifier()}/${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const contentType =
    mime || response.headers.get("content-type") || "application/octet-stream";
  const multipart = await bucket().createMultipartUpload(key, {
    httpMetadata: { contentType },
  });
  const parts: UploadedPart[] = [];
  let pending = new Uint8Array(0);
  let size = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      const combined = new Uint8Array(pending.length + value.length);
      combined.set(pending);
      combined.set(value, pending.length);
      pending = combined;
      while (pending.length >= 8 * 1024 * 1024) {
        const part = pending.slice(0, 8 * 1024 * 1024);
        pending = pending.slice(8 * 1024 * 1024);
        parts.push(await multipart.uploadPart(parts.length + 1, part));
      }
    }
    if (pending.length || !parts.length)
      parts.push(await multipart.uploadPart(parts.length + 1, pending));
    await multipart.complete(parts);
  } catch (error) {
    await multipart.abort();
    throw error;
  } finally {
    reader.releaseLock();
  }
  const file: MediaFile = {
    key,
    name,
    mime: contentType,
    size,
    url: `/api/media/${key}`,
  };
  await save("files", { id: key, ...file });
  return file;
}
