import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { pullStoryboardVersion } from "@/lib/storyboards.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const version = new URL(request.url).searchParams.get("version");
    return jsonResponse(await pullStoryboardVersion(getSql(), ctx.org_id, id, { versionNumber: version }), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
