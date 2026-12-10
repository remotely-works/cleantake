import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { pushStoryboardVersion } from "@/lib/storyboards.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const rows = await getSql()`
      SELECT s.*, r.full_name AS repo_full_name
      FROM storyboards s
      LEFT JOIN repositories r ON r.id = s.repository_id
      WHERE s.org_id = ${ctx.org_id}
      ORDER BY s.updated_at DESC
    `;
    return jsonResponse({ storyboards: rows }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "creator" });
    const body = await request.json();
    const res = await pushStoryboardVersion(getSql(), ctx, {
      manifest: body.manifest,
      captures: body.captures,
      repositoryFullName: body.repository || body.manifest?.repository || null,
      commitSha: body.commit_sha || null,
      prNumber: body.pr_number || null,
      origin: publicOrigin(request),
    });
    return jsonResponse(res, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
