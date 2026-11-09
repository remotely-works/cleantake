import path from "node:path";

export const mediaStoragePath =
  process.env.MEDIA_STORAGE_PATH || path.join(process.cwd(), ".data/media");
export const mediaEngineUrl =
  process.env.MEDIA_ENGINE_URL ?? "http://127.0.0.1:5293";
