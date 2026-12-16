import { getSql } from "@/db/client.mjs";
import { refuseRenderer, rendererToken } from "@/lib/github-renders.mjs";
import { errorResponse } from "@/lib/http.mjs";

export async function POST(request: Request) {
  const refusal = refuseRenderer(request);
  if (refusal) return refusal;
  try {
    const result = await rendererToken(getSql(), await request.json());
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
