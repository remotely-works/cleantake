import { Container } from "@cloudflare/containers";

export class RenderWorker extends Container {
  defaultPort = 5310;
  sleepAfter = "10m";
  enableInternet = true;

  constructor(ctx, env) {
    super(ctx, env);
    if (env.WORKER_SECRET) this.envVars = { WORKER_SECRET: env.WORKER_SECRET };
  }

  /** Keep the container alive while it still runs background render or map jobs. */
  async onActivityExpired() {
    const health = await this.containerFetch("http://container/health", {}, 5310).then((r) => r.json()).catch(() => null);
    if (health?.busy > 0) {
      this.renewActivityTimeout();
      return;
    }
    await this.stop();
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ ok: true, service: "cleantake-cloud-worker", engine: "nanoframes" });
    }
    if (env.WORKER_SECRET) {
      const auth = request.headers.get("authorization") || "";
      if (auth !== `Bearer ${env.WORKER_SECRET}`) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
    }
    if (request.method === "POST" && ["/render", "/render-pr", "/map"].includes(url.pathname)) {
      const bodyText = await request.text();
      let parsed = {};
      try { parsed = JSON.parse(bodyText); } catch {}
      const jobKey = String(parsed.job_id || crypto.randomUUID());
      const stub = env.RENDER_WORKER.get(env.RENDER_WORKER.idFromName(jobKey));
      const res = await stub.fetch(new Request(`http://container:5310${url.pathname}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(env.WORKER_SECRET ? { Authorization: `Bearer ${env.WORKER_SECRET}` } : {}),
        },
        body: bodyText,
      }));
      return new Response(res.body, { status: res.status, headers: { "Content-Type": "application/json" } });
    }
    return Response.json({ error: "Not found" }, { status: 404 });
  },
};
