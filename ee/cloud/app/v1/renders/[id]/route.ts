import { getSql } from "@/db/client.mjs";
import { publicOrigin, requireAuth } from "@/lib/auth.mjs";
import { getRenderJobStatus } from "@/lib/renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const inline = new URL(request.url).searchParams.get("inline") === "1";
    return jsonResponse(await getRenderJobStatus(getSql(), ctx.org_id, id, { origin: publicOrigin(request), includeBase64: inline }), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
