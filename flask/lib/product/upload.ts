import { inspectMedia, type WorkspaceStore } from "./client-store";
import type { MediaFile } from "./types";
type Transfer = {
  id: string;
  assetId: string;
  versionId: string;
  complete: boolean;
  parts: { partNumber: number; etag: string }[];
};
export async function transferAttachment(
  file: Blob,
  name: string,
  store: WorkspaceStore,
  progress?: (percent: number) => void,
): Promise<MediaFile> {
  const key = `flask-attachment:${name}:${file.size}:${file instanceof File ? file.lastModified : ""}`;
  let transfer: Transfer | undefined;
  const saved = localStorage.getItem(key);
  if (saved) {
    const response = await fetch(`/api/uploads/${saved}`);
    if (response.ok) transfer = await response.json();
  }
  if (!transfer) {
    transfer = await store.mutate<Transfer>("uploads", "POST", {
      attachment: true,
      name,
      size: file.size,
      mime: file.type,
    });
    localStorage.setItem(key, transfer.id);
  }
  if (!transfer.complete) {
    for (
      let offset = 0, part = 1;
      offset < file.size;
      offset += 8 * 1024 * 1024, part++
    ) {
      if (!transfer.parts.some((value) => value.partNumber === part)) {
        const response = await fetch(`/api/uploads/${transfer.id}/${part}`, {
          method: "PUT",
          body: file.slice(offset, offset + 8 * 1024 * 1024),
        });
        if (!response.ok)
          throw new Error(
            "Upload interrupted. Select the same file to resume.",
          );
      }
      progress?.(
        Math.round(
          (Math.min(file.size, offset + 8 * 1024 * 1024) / file.size) * 100,
        ),
      );
    }
  }
  const completed = await store.mutate<{ file: MediaFile }>(
    `uploads/${transfer.id}`,
    "POST",
    {},
  );
  localStorage.removeItem(key);
  return completed.file;
}
export async function transferFile(
  file: File,
  store: WorkspaceStore,
  options: {
    folderId?: string;
    versionOf?: string;
    progress: (percent: number) => void;
    created: (id: string) => void;
    handle: (xhr: XMLHttpRequest | null, id: string | null) => void;
  },
) {
  const key = `flask-transfer:${file.name}:${file.size}:${file.lastModified}:${options.versionOf || ""}:${options.folderId || ""}`;
  let transfer: Transfer | undefined;
  const saved = localStorage.getItem(key);
  if (saved) {
    try {
      const response = await fetch(`/api/uploads/${saved}`);
      if (response.ok) transfer = (await response.json()) as Transfer;
    } catch {}
  }
  if (!transfer) {
    const metadata = await inspectMedia(file);
    const result = await store.mutate<Transfer>("uploads", "POST", {
      name: file.name,
      mime: file.type,
      size: file.size,
      ...metadata,
      folderId: options.folderId,
      versionOf: options.versionOf,
    });
    transfer = result;
    localStorage.setItem(key, transfer.id);
  }
  const current = transfer;
  options.created(current.assetId);
  if (!current.complete) {
    const size = 8 * 1024 * 1024;
    for (
      let offset = 0, partNumber = 1;
      offset < file.size;
      offset += size, partNumber++
    ) {
      if (current.parts.some((part) => part.partNumber === partNumber)) {
        options.progress(
          Math.round((Math.min(file.size, offset + size) / file.size) * 100),
        );
        continue;
      }
      const chunk = file.slice(offset, Math.min(offset + size, file.size));
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        options.handle(xhr, current.id);
        xhr.open("PUT", `/api/uploads/${current.id}/${partNumber}`);
        xhr.upload.onprogress = (event) =>
          options.progress(
            Math.round(((offset + event.loaded) / file.size) * 100),
          );
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else {
            let message = "Upload failed; select the same file to resume";
            try {
              message = JSON.parse(xhr.responseText).error || message;
            } catch {}
            reject(new Error(message));
          }
        };
        xhr.onerror = () =>
          reject(
            new Error(
              "Connection interrupted. Select the same file to resume.",
            ),
          );
        xhr.onabort = () => reject(new Error("Upload canceled"));
        xhr.send(chunk);
      });
    }
  }
  const completed = await store.mutate<{
    asset: { id: string };
    version: { id: string };
  }>(`uploads/${current.id}`, "POST", {});
  localStorage.removeItem(key);
  options.handle(null, null);
  if (
    file.type.startsWith("video/") &&
    !file.type.includes("mp4") &&
    !file.type.includes("webm")
  ) {
    try {
      await store.mutate(
        `versions/${completed.version.id}/process`,
        "POST",
        {},
      );
    } catch (error) {
      throw new Error(
        `Original saved. ${error instanceof Error ? error.message : "Video processing is unavailable"}`,
      );
    }
  }
  return completed;
}
