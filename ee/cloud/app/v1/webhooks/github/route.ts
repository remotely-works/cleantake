import { createHmac, timingSafeEqual } from "node:crypto";
import { getSql } from "@/db/client.mjs";
import { publicOrigin } from "@/lib/auth.mjs";
import { handleInstallationWebhook } from "@/lib/org-sync.mjs";
import { refreshStoryboardForMergedPr } from "@/lib/storyboard-maps.mjs";
import { handleGithubPrWebhook } from "@/lib/renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

function verifySignature(raw, header, secret) {
  if (!secret) return true;
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from("sha256=" + createHmac("sha256", secret).update(raw).digest("hex"));
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    const sig = request.headers.get("x-hub-signature-256") || "";
    if (!verifySignature(raw, sig, process.env.GITHUB_WEBHOOK_SECRET)) {
      return jsonResponse({ error: "Invalid GitHub webhook signature" }, 401);
    }
    const event = request.headers.get("x-github-event") || "";
    if (event === "installation" || event === "installation_repositories") {
      return jsonResponse(await handleInstallationWebhook(getSql(), event, JSON.parse(raw)), 200);
    }
    if (event !== "pull_request") return jsonResponse({ ignored: true, event }, 200);
    const payload = JSON.parse(raw);
    if (payload.action === "closed") {
      return jsonResponse(await refreshStoryboardForMergedPr(getSql(), payload, { origin: publicOrigin(request) }), 200);
    }
    return jsonResponse(await handleGithubPrWebhook(getSql(), payload, { origin: publicOrigin(request) }), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
