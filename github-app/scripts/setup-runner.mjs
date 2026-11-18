import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { cache, connection, requireOperator, saveJSON } from "../lib/runtime.mjs";

try {
  await requireOperator();
  const previous = await connection();
  const workerUrl = process.env.CLEANTAKE_WORKER_URL ?? previous?.workerUrl ?? "https://cleantake-github-app.jan-carbonell.workers.dev";
  const endpoint = new URL(workerUrl);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== "/") throw new Error("CLEANTAKE_WORKER_URL must be an HTTPS origin.");
  const config = { workerUrl: endpoint.origin, runnerToken: previous?.runnerToken ?? randomBytes(32).toString("hex") };
  if (process.env.CLEANTAKE_USE_HOSTED_PLANNER === "1" || previous?.plannerUrl) config.plannerUrl = endpoint.origin;
  await mkdir(cache, { recursive: true, mode: 0o700 });
  await saveJSON(join(cache, "connection.json"), config);
  console.log("Saved the runner connection locally with mode 0600. Videos are stored in the Worker's private R2 bucket.");
} catch (error) { console.error(error.message); process.exitCode = 1; }
