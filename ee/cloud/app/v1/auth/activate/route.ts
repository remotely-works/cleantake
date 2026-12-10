import { getSql } from "@/db/client.mjs";
import { approveDeviceCode, requireAuth } from "@/lib/auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const body = await request.json();
    if (!body?.user_code) return jsonResponse({ error: "user_code is required" }, 400);
    return jsonResponse(await approveDeviceCode(getSql(), { userCode: body.user_code, userId: ctx.user_id, orgId: ctx.org_id }), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
