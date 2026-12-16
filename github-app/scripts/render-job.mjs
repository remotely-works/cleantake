import { produceVideo } from "../lib/video.mjs";
import { uploadVideo } from "../lib/storage.mjs";
import { publicFailure } from "../failure.mjs";

const scriptStartedAt = Date.now();
const job = JSON.parse(process.env.JOB);
const workerUrl = process.env.CLEANTAKE_WORKER_URL;
const secret = process.env.RENDER_SECRET;
const stages = [];
let stage = "Starting the renderer";
const progress = async message => {
  stage = message;
  stages.push({ stage: message, seconds: Math.round((Date.now() - scriptStartedAt) / 100) / 10 });
  console.log(`${stages.at(-1).seconds}s ${message}`);
};
const post = (path, body) => fetch(`${workerUrl}/api/jobs/${job.id}/${path}`, {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
  headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json", "User-Agent": "cleantake-github-app" }, body: JSON.stringify(body),
});

try {
  const receipt = await produceVideo(job.repository, job.number, job.headSha, progress,
    { duration: job.profile?.duration, theme: job.profile?.theme, ...job.request }, job.brand, job.recap);
  await progress("Uploading the video and thumbnail");
  const result = await uploadVideo(receipt, job, { workerUrl, secret });
  await progress("Publishing the video link");
  const timings = { containerStartSeconds: Math.round((scriptStartedAt - job.startedAt) / 100) / 10, stages };
  const response = await post("complete", { result: { ...result, timings } });
  if (!response.ok) throw new Error(`Publishing the video link failed: HTTP ${response.status}.`);
  console.log(JSON.stringify(timings));
} catch (error) {
  const message = publicFailure(error, [secret, process.env.GH_TOKEN, process.env.BRIDGE_TOKEN, process.env.OPENROUTER_API_KEY, process.env.ELEVENLABS_API_KEY]).replaceAll("/app/", "<repo>/");
  console.error("Cleantake renderer:", message);
  await post("failed", { error: message, failureStage: stage }).catch(notification => console.error("Cleantake failure report:", notification.message));
  process.exitCode = 1;
}
