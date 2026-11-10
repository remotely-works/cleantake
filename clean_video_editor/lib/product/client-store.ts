import type { WorkspaceState } from "./types";
export function createWorkspaceStore(initial: WorkspaceState) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  let interval: ReturnType<typeof setInterval> | undefined;
  let refreshing = false;
  const refresh = async () => {
    if (refreshing) return;
    refreshing = true;
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      if (response.ok) {
        snapshot = await response.json();
        listeners.forEach((listener) => listener());
        void import("./frame-client")
          .then(({ processFrameJobs }) => processFrameJobs(snapshot))
          .catch(() => {});
      }
    } finally {
      refreshing = false;
    }
  };
  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1)
        interval = setInterval(() => void refresh().catch(() => {}), 5000);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) clearInterval(interval);
      };
    },
    async mutate<T = void>(path: string, method: string, body?: unknown) {
      const response = await fetch(`/api/${path}`, {
        method,
        headers:
          body instanceof FormData
            ? {
                "x-flask-member":
                  localStorage.getItem("flask-active-member") || "john",
              }
            : {
                "Content-Type": "application/json",
                "x-flask-member":
                  localStorage.getItem("flask-active-member") || "john",
              },
        body:
          body instanceof FormData
            ? body
            : body === undefined
              ? undefined
              : JSON.stringify(body),
      });
      const data = (await response.json()) as T & { error?: string };
      if (!response.ok) throw new Error(data.error || "Request failed");
      await refresh();
      return data as T;
    },
    refresh,
  };
}
export type WorkspaceStore = ReturnType<typeof createWorkspaceStore>;
export async function inspectMedia(file: File): Promise<{
  duration: number;
  width: number;
  height: number;
  thumbnail: string;
}> {
  if (file.type.startsWith("image/"))
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(640, image.width);
        canvas.height = (canvas.width * image.height) / image.width;
        canvas
          .getContext("2d")
          ?.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve({
          duration: 0,
          width: image.width,
          height: image.height,
          thumbnail: canvas.toDataURL("image/jpeg", 0.75),
        });
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read image"));
      };
      image.src = url;
    });
  if (!file.type.startsWith("video/"))
    return { duration: 0, width: 0, height: 0, thumbnail: "" };
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.muted = true;
    video.preload = "metadata";
    let settled = false;
    const done = (thumbnail = "") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth,
        height: video.videoHeight,
        thumbnail,
      });
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => done(), 8000);
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.5, video.duration / 2);
    };
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(640, video.videoWidth);
        canvas.height = (canvas.width * video.videoHeight) / video.videoWidth;
        canvas
          .getContext("2d")
          ?.drawImage(video, 0, 0, canvas.width, canvas.height);
        done(canvas.toDataURL("image/jpeg", 0.75));
      } catch {
        done();
      }
    };
    video.onerror = () => done();
    video.src = url;
  });
}
