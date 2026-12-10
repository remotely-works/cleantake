import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { connectRepoWebhook, listOrgRepos } from "@/lib/repos.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

/**
 * Connect an individual repository via per-repo webhook (works for repo admins without org-owner rights).
 */
export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const body = await request.json();
    const repo = await connectRepoWebhook(getSql(), ctx.org_id, body?.repository, {
      webhookId: body?.webhook_id || null,
      enablePrVideos: body?.pr_videos_enabled !== false,
    });
    const webhookUrl = `${publicOrigin(request)}/v1/webhooks/github`;
    return jsonResponse({
      repository: repo,
      webhook_url: webhookUrl,
      events: ["pull_request"],
      content_type: "application/json",
      repositories: await listOrgRepos(getSql(), ctx.org_id),
    }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
