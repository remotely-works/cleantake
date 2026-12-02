import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { addStoryboardComment, getStoryboardWithVersions, updateStoryboardSelection } from "@/lib/storyboards.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const version = new URL(request.url).searchParams.get("version");
    return jsonResponse(await getStoryboardWithVersions(getSql(), ctx.org_id, id, version), 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const body = await request.json();
    return jsonResponse(await updateStoryboardSelection(getSql(), ctx.org_id, id, {
      versionNumber: body.version_number || null,
      selectedIds: body.selectedIds,
    }), 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const body = await request.json();
    const { storyboard, version } = await getStoryboardWithVersions(getSql(), ctx.org_id, id, body.version_number || null);
    const comment = await addStoryboardComment(getSql(), ctx, storyboard.id, {
      versionId: body.version_id || version.id,
      screenId: body.screen_id || "general",
      body: body.body,
      x: body.x ?? null,
      y: body.y ?? null,
    });
    return jsonResponse({ comment }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
