import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { getStoryboardMap } from "@/lib/storyboard-maps.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    return jsonResponse(await getStoryboardMap(getSql(), ctx.org_id, id, { origin: publicOrigin(request) }), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
