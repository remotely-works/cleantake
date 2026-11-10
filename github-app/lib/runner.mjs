import { activity, connection, operator, root, serial, voiceKey } from "./runtime.mjs";
import { collectPR } from "./pr-context.mjs";
import { produceVideo } from "./video.mjs";
import { uploadVideo } from "./storage.mjs";
import { homedir } from "node:os";
import { bridgeStatus } from "./bridge.mjs";
import { publicFailure } from "../failure.mjs";

async function cloud(path, body) {
  const config = await connection();
  if (!config?.runnerToken) throw new Error("The local runner connection has not been configured.");
  const response = await fetch(`${config.workerUrl}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${config.runnerToken}`, "Content-Type": "application/json", "User-Agent": "OpenAI File Downloader, XaiImageApiFetch/1.0" },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000), redirect: "error",
  });
  const text = await response.text();
  let result;
  try { result = JSON.parse(text); } catch { result = { error: text.slice(0, 500) }; }
  if (!response.ok) throw new Error(result.error ?? `The webhook service returned HTTP ${response.status}.`);
  return result;
}

export async function listJobs() {
  if (!(await connection())) return [];
  return (await cloud("/api/jobs")).map(({ id, repository, number, title, status, progress, error, watchUrl, published, commentUrl, result }) => ({ id, repository, number, title, status, progress, error, watchUrl, published, commentUrl, editorUrl: result?.editorUrl }));
}

export async function submitPR(repository, number) {
  const bridge = await bridgeStatus();
  if (!bridge.connected) throw new Error(bridge.error);
  const context = await collectPR(repository, Number(number));
  return cloud("/api/jobs", {
    repository, number: context.number, title: context.title, repositoryId: context.repositoryId,
    installationId: operator.installationId, headSha: context.headSha, baseSha: context.baseSha,
  });
}

export function startRunner({ request = cloud, readConnection = connection, checkBridge = bridgeStatus, withLock = serial } = {}) {
  const state = { running: false, connected: false, error: null, jobId: null };
  let stopped = false;
  let checking = false;
  const tick = async () => {
    if (stopped || checking || state.running) return;
    checking = true;
    let job;
    try {
      if (!(await readConnection())) { state.error = "Run the private storage and runner setup."; return; }
      activity.production = true;
      job = await request("/api/jobs/lease", {});
      state.connected = true;
      state.error = null;
      if (!job) return;
      state.running = true;
      state.jobId = job.id;
      await withLock(async () => {
        const progress = message => {
          job.progress = message;
          return request(`/api/jobs/${job.id}/progress`, { leaseId: job.leaseId, progress: message });
        };
        await progress("Checking ai-api-sub-bridge");
        const bridge = await checkBridge();
        if (!bridge.connected) throw new Error(bridge.error);
        const receipt = await produceVideo(job.repository, job.number, job.headSha, progress,
          { duration: job.profile?.duration, theme: job.profile?.theme, ...job.request });
        await progress("Uploading the private video and thumbnail");
        const result = await uploadVideo(receipt);
        await progress("Publishing the video link");
        await request(`/api/jobs/${job.id}/complete`, { leaseId: job.leaseId, result });
      });
    } catch (error) {
      const config = await readConnection().catch(() => null);
      const secrets = [config?.runnerToken, config?.supabaseServiceKey, process.env.GH_TOKEN, process.env.GITHUB_TOKEN, await voiceKey().catch(() => null)];
      state.error = publicFailure(error, secrets).replaceAll(root, "<repo>/").replaceAll(homedir(), "<home>");
      if (!job) state.connected = false;
      if (job) await request(`/api/jobs/${job.id}/failed`, { leaseId: job.leaseId, error: state.error, failureStage: job.progress }).catch(notification => console.error("Cleantake failure notification:", publicFailure(notification, secrets)));
      console.error("Cleantake runner:", state.error);
    } finally {
      checking = false;
      state.running = false;
      state.jobId = null;
      activity.production = false;
    }
  };
  const timer = setInterval(tick, 10000);
  tick();
  return { status: () => ({ ...state, busy: activity.production }), stop: () => { stopped = true; clearInterval(timer); } };
}
