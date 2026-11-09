export async function buildFilmstrip(
  url: string,
  count: number,
  onFrame: (frame: { time: number; url: string }) => void,
  isCanceled: () => boolean,
) {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("The video could not be read"));
      video.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = Math.round((160 * video.videoHeight) / video.videoWidth);
    const context = canvas.getContext("2d");
    if (!context) return;
    for (let i = 0; i < count; i++) {
      if (isCanceled()) return;
      const time = Math.min(
        video.duration - 0.01,
        (i * video.duration) / count,
      );
      if (Math.abs(video.currentTime - time) > 0.01)
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
          video.currentTime = time;
        });
      if (isCanceled()) return;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      onFrame({ time, url: canvas.toDataURL("image/jpeg", 0.65) });
    }
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
