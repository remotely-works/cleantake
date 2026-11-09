import "./request-user-agent.mjs";
import path from "node:path";
import { userInfo } from "node:os";
import { fileURLToPath } from "node:url";

export const projectRoot = fileURLToPath(new URL("../", import.meta.url));
process.chdir(projectRoot);
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
process.env.DATABASE_URL ||= `postgresql://${encodeURIComponent(userInfo().username)}@127.0.0.1:5432/cleantake_flask`;
process.env.MEDIA_STORAGE_PATH = path.resolve(
  projectRoot,
  process.env.MEDIA_STORAGE_PATH || ".data/media",
);
process.env.NEXT_TELEMETRY_DISABLED = "1";
