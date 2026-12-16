import { createHmac, timingSafeEqual } from "node:crypto";
import { getSql } from "@/db/client.mjs";
import { handleInstallationWebhook } from "@/lib/org-sync.mjs";
import { eligibleRepository } from "@/lib/github-app.mjs";
import { rendererAccess } from "@/lib/github-renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

function verifySignature(raw: string, header: string, secret: string | undefined) {
  if (!secret || !/^sha256=[a-f0-9]{64}$/.test(header)) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(header.slice(7), "hex"));
}

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (!verifySignature(raw, request.headers.get("x-hub-signature-256") || "", process.env.GITHUB_WEBHOOK_SECRET)) {
      return jsonResponse({ error: "Invalid GitHub webhook signature" }, 401);
    }
    const event = request.headers.get("x-github-event");
    const payload = JSON.parse(raw);
    if (event === "installation" || event === "installation_repositories") {
      return jsonResponse(await handleInstallationWebhook(getSql(), event, payload));
    }
    const manual = event === "issue_comment" && payload.action === "created" && payload.issue?.pull_request
      && payload.comment?.user?.type === "User" && /@cleantake\b/i.test(payload.comment?.body ?? "");
    const open = event === "pull_request" && payload.action === "opened";
    const merge = event === "pull_request" && payload.action === "closed" && payload.pull_request?.merged === true;
    if ((!manual && !open && !merge) || !eligibleRepository(payload.repository)
      || (!manual && payload.pull_request?.head?.repo?.id !== payload.repository.id)) {
      return jsonResponse({ ignored: true });
    }
    const access = await rendererAccess(getSql(), payload.repository?.full_name, payload.installation?.id);
    if (!access || (!manual && access.frequency !== (open ? "pr_open" : "pr_merge"))) {
      return jsonResponse({ ignored: true });
    }
    const origin = process.env.RENDERER_URL || (process.env.VERCEL_ENV === "production"
      ? "https://cleantake-github-app.jan-carbonell.workers.dev" : null);
    const secret = process.env.CLOUD_SYNC_SECRET;
    if (!origin || !secret) return jsonResponse({ error: "Renderer is not configured" }, 503);
    const body = JSON.stringify({ event, payload });
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    const response = await fetch(new URL("/internal/github", origin), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8500), body,
      headers: { "Content-Type": "application/json", "X-CleanTake-Signature": `sha256=${signature}` },
    });
    if (!response.ok) return jsonResponse({ error: `Renderer HTTP ${response.status}. Redeliver this event.` }, 502);
    return jsonResponse({ received: true });
  } catch (error) {
    return errorResponse(error);
  }
}
