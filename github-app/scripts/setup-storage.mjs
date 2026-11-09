import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { cache, connection, requireOperator, saveJSON } from "../lib/runtime.mjs";
import { storageRequest } from "../lib/storage.mjs";

try {
  await requireOperator();
  const project = process.argv[2];
  if (!/^[a-z]{20}$/.test(project ?? "")) throw new Error("Usage: node scripts/setup-storage.mjs supabase-project-ref");
  const result = spawnSync("supabase", ["projects", "api-keys", "--project-ref", project, "--output", "json"], { encoding: "utf8", timeout: 30000 });
  if (result.status !== 0) throw new Error("Supabase key lookup failed. Check supabase login and project access.");
  const key = JSON.parse(result.stdout).find(item => item.name === "service_role")?.api_key;
  if (!key) throw new Error("The selected project has no accessible server-side service-role key.");
  const previous = await connection();
  const workerUrl = process.env.CLEANTAKE_WORKER_URL ?? previous?.workerUrl ?? "https://cleantake-github-app.jan-carbonell.workers.dev";
  const endpoint = new URL(workerUrl);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== "/") throw new Error("CLEANTAKE_WORKER_URL must be an HTTPS origin.");
  const config = {
    workerUrl: endpoint.origin,
    runnerToken: previous?.runnerToken ?? randomBytes(32).toString("hex"),
    supabaseUrl: `https://${project}.supabase.co`, supabaseServiceKey: key, bucket: "cleantake-pr-videos",
  };
  if (process.env.CLEANTAKE_USE_HOSTED_PLANNER === "1" || previous?.plannerUrl) config.plannerUrl = endpoint.origin;
  const response = await storageRequest(config, `/bucket/${config.bucket}`);
  let bucket;
  if (response.ok) bucket = await response.json();
  else if (response.status === 404 || response.status === 400) {
    const created = await storageRequest(config, "/bucket", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: config.bucket, name: config.bucket, public: false, file_size_limit: 49000000, allowed_mime_types: ["video/mp4", "image/jpeg"] }),
    });
    if (!created.ok) throw new Error(`Private bucket creation failed: Supabase HTTP ${created.status}.`);
    bucket = await (await storageRequest(config, `/bucket/${config.bucket}`)).json();
  } else throw new Error(`Private bucket lookup failed: Supabase HTTP ${response.status}.`);
  if (bucket.public !== false || bucket.id !== config.bucket) throw new Error("The expected private bucket could not be verified. No public bucket will be used.");
  await mkdir(cache, { recursive: true, mode: 0o700 });
  await saveJSON(join(cache, "connection.json"), config);
  console.log(`Verified private bucket ${config.bucket} in project ${project}. Server credentials saved locally with mode 0600; no database tables were changed.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
