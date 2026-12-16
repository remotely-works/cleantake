import { jobStore } from "./jobs.mjs";
import { installationToken } from "./github.mjs";
import { failJob } from "./video-api.mjs";
import { publicFailure } from "../failure.mjs";

const deadline = 45 * 60 * 1000;
const retryDelay = 30000;
const maxStarts = 10;

/**
 * Owns the container for one PR video job, named by the job ID. Retries a failed start every
 * 30 seconds, for example during a container rollout, and fails the job after 45 minutes.
 */
export class Renderer {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    if (!(await this.ctx.storage.get("job"))) await this.ctx.storage.put({ job: await request.json(), starts: 0 });
    return Response.json({ renderer: await this.start() });
  }

  async start() {
    const container = this.ctx.container;
    const job = await this.ctx.storage.get("job");
    if (container?.running || await this.ctx.storage.get("startedAt")) return "running";
    const starts = (await this.ctx.storage.get("starts")) + 1;
    await this.ctx.storage.put("starts", starts);
    try {
      if (!container) throw new Error("The renderer container is not configured.");
      for (const name of ["PUBLIC_ORIGIN", "ELEVENLABS_API_KEY"]) if (!this.env[name]) throw new Error(`Set ${name} for the hosted renderer.`);
      const bridge = this.env.BRIDGE && this.env.BRIDGE_TOKEN ? { BRIDGE_URL: `${this.env.PUBLIC_ORIGIN}/api/jobs/${job.id}/bridge`, BRIDGE_TOKEN: job.renderSecret } : {};
      const fallback = this.env.OPENROUTER_API_KEY ? { OPENROUTER_API_KEY: this.env.OPENROUTER_API_KEY } : {};
      if (!bridge.BRIDGE_URL && !fallback.OPENROUTER_API_KEY) throw new Error("Bind BRIDGE and set BRIDGE_TOKEN, or set OPENROUTER_API_KEY, for the hosted renderer.");
      const githubToken = await installationToken(job, this.env, AbortSignal.timeout(10000), { pull_requests: "read" });
      container.start({
        entrypoint: ["node", "github-app/scripts/render-job.mjs"],
        enableInternet: true,
        env: {
          JOB: JSON.stringify({ id: job.id, repository: job.repository, number: job.number, headSha: job.headSha, recap: job.recap, request: job.request, profile: job.profile, brand: job.brand ?? null, startedAt: Date.now() }),
          GH_TOKEN: githubToken, RENDER_SECRET: job.renderSecret, CLEANTAKE_WORKER_URL: this.env.PUBLIC_ORIGIN,
          ...bridge, ...fallback, ELEVENLABS_API_KEY: this.env.ELEVENLABS_API_KEY,
        },
      });
      await container.setInactivityTimeout(deadline);
      this.ctx.waitUntil(container.monitor().catch(error => console.error(`Cleantake renderer ${job.id.slice(0, 8)} stopped:`, error.exitCode ?? "", error.message)));
      await this.ctx.storage.put("startedAt", Date.now());
      await this.ctx.storage.setAlarm(Date.now() + deadline);
      return "started";
    } catch (error) {
      console.error(`Cleantake renderer start ${starts} failed:`, error.message);
      if (starts < maxStarts) { await this.ctx.storage.setAlarm(Date.now() + retryDelay); return "retrying"; }
      await failJob(this.env, job.id, publicFailure(error), "Starting the hosted renderer");
      return "failed";
    }
  }

  async alarm() {
    if (!(await this.ctx.storage.get("startedAt"))) { await this.start(); return; }
    const job = await this.ctx.storage.get("job");
    const current = await (await jobStore(this.env, `/job/${job.id}`)).json();
    if (current.status === "running") await failJob(this.env, job.id, "The hosted renderer did not finish within 45 minutes.", current.progress);
    if (this.ctx.container?.running) await this.ctx.container.destroy();
  }
}

/** Starts the container for one announced job. Returns "started", "retrying", "running", or "failed". */
export async function startRenderer(env, job, renderSecret) {
  const response = await env.RENDERER.get(env.RENDERER.idFromName(job.id)).fetch("https://renderer.internal/start", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...job, renderSecret }),
  });
  return (await response.json()).renderer;
}
