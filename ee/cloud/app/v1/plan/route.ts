import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { proxyPlan } from "@/lib/proxies.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "creator" });
    const body = await request.json();
    return jsonResponse(await proxyPlan(getSql(), ctx, body), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
