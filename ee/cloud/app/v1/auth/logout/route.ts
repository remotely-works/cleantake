import { getSql } from "@/db/client.mjs";
import { revokeSession } from "@/lib/auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  try {
    await revokeSession(request, getSql());
    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
