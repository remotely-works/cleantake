import { getSql } from "@/db/client.mjs";
import { pollDeviceToken } from "@/lib/auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body?.device_code) return jsonResponse({ error: "device_code is required" }, 400);
    return jsonResponse(await pollDeviceToken(getSql(), body.device_code), 200);
  } catch (error) {
    return errorResponse(error);
  }
}
