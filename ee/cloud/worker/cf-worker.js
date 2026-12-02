import { Container } from "@cloudflare/containers";

export class RenderWorker extends Container {
  defaultPort = 5310;
  sleepAfter = "10m";
  enableInternet = true;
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
    if (request.method === "POST" && (url.pathname === "/render" || url.pathname === "/render-pr")) {
      const bodyText = await request.text();
      let parsed = {};
      try { parsed = JSON.parse(bodyText); } catch {}
      const jobKey = String(parsed.job_id || crypto.randomUUID());
      const id = env.RENDER_WORKER.idFromName(jobKey);
      const stub = env.RENDER_WORKER.get(id);
      const forward = () => stub.fetch(new Request(`http://container:5310${url.pathname}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(env.WORKER_SECRET ? { Authorization: `Bearer ${env.WORKER_SECRET}` } : {}),
        },
        body: bodyText,
      }));
      ctx.waitUntil(forward().catch((err) => console.error("worker container error:", err)));
      return Response.json({ accepted: true, job_id: jobKey }, { status: 202 });
    }
    return Response.json({ error: "Not found" }, { status: 404 });
  },
};
