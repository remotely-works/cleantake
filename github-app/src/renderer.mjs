import { jobStore } from "./jobs.mjs";

const inactivityTimeout = 60 * 60 * 1000;

/** Owns the single hosted renderer container. The container drains the job queue, then exits. */
export class Renderer {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    if (ctx.container?.running) void ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(inactivityTimeout));
  }

  async fetch() {
    try { return Response.json({ renderer: await this.wake() }); }
    catch (error) {
      await this.ctx.storage.setAlarm(Date.now() + 30000);
      return Response.json({ error: `${error.message} Retrying in 30 seconds.` }, { status: 503 });
    }
  }

  /** Retries a failed start while announced jobs are still queued, for example during a container rollout. */
  async alarm() {
    const jobs = await (await jobStore(this.env, "/list")).json();
    if (!jobs.some(job => job.status === "queued" && job.commentUrl)) return;
    try { await this.wake(); }
    catch (error) {
      console.error("Cleantake renderer start retry failed:", error.message);
      await this.ctx.storage.setAlarm(Date.now() + 60000);
    }
  }

  async wake() {
    const container = this.ctx.container;
    if (!container) throw new Error("The renderer container is not configured.");
    if (container.running) return "running";
    if (!this.env.PUBLIC_ORIGIN || !this.env.RUNNER_TOKEN || !this.env.ELEVENLABS_API_KEY) throw new Error("Set PUBLIC_ORIGIN, RUNNER_TOKEN, and ELEVENLABS_API_KEY for the hosted renderer.");
    container.start({
      entrypoint: ["node", "github-app/scripts/container.mjs"],
      enableInternet: true,
      env: {
        CLEANTAKE_WORKER_URL: this.env.PUBLIC_ORIGIN, RUNNER_TOKEN: this.env.RUNNER_TOKEN,
        CLEANTAKE_PLANNER_URL: this.env.PUBLIC_ORIGIN, CLEANTAKE_PLANNER_TOKEN: this.env.RUNNER_TOKEN,
        ELEVENLABS_API_KEY: this.env.ELEVENLABS_API_KEY,
      },
    });
    await container.setInactivityTimeout(inactivityTimeout);
    this.ctx.waitUntil(container.monitor().then(() => console.log("Cleantake renderer drained the queue"), error => console.error("Cleantake renderer stopped:", error.message)));
    return "started";
  }
}

/** Starts the hosted renderer when it is configured; does nothing for Mac-only deployments. */
export async function wakeRenderer(env) {
  if (!env.RENDERER) return "disabled";
  const response = await env.RENDERER.get(env.RENDERER.idFromName("renderer")).fetch("https://renderer.internal/wake", { method: "POST" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.renderer;
}

/** Starts the renderer when an announced job is still queued, for jobs queued while it was exiting. */
export async function wakeForQueuedJobs(env) {
  const jobs = await (await jobStore(env, "/list")).json();
  if (jobs.some(job => job.status === "queued" && job.commentUrl)) return wakeRenderer(env);
  return "idle";
}
