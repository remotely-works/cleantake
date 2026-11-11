import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
process.env.NEXT_TELEMETRY_DISABLED = "1";

const [mode = "dev", ...args] = process.argv.slice(2);
if (!["dev", "build", "start"].includes(mode)) throw new Error("Expected dev, build or start.");
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const server = mode === "build" ? [] : ["--hostname", "127.0.0.1", ...(args.includes("--port") || args.includes("-p") ? [] : ["--port", "5292"])];
const child = spawn(process.execPath, [next, mode, ...server, ...args], { stdio: "inherit", env: process.env });
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on("exit", (code) => { process.exitCode = code ?? 1; });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
