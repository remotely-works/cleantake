import { getSql } from "@/db/client.mjs";
import { refuseRenderer, rendererBrand } from "@/lib/github-renders.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  const refusal = refuseRenderer(request);
  if (refusal) return refusal;
  try {
    return jsonResponse(await rendererBrand(getSql(), new URL(request.url).searchParams.get("repo")));
  } catch (error) {
    return errorResponse(error);
  }
}
