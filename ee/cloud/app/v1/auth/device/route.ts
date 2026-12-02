import { getSql } from "@/db/client.mjs";
import { publicOrigin, startDeviceFlow } from "@/lib/auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const res = await startDeviceFlow(getSql(), { client: body.client || "cleantake-cli", origin: publicOrigin(request) });
    return jsonResponse(res, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
