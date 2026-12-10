import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { orgUsageSummary } from "@/lib/billing.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    return jsonResponse(await orgUsageSummary(getSql(), ctx.org_id), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
