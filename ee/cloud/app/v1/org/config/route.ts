import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { resolveOrgConfig, updateOrgBrand } from "@/lib/brand.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const repo = new URL(request.url).searchParams.get("repo");
    const config = await resolveOrgConfig(getSql(), ctx.org_id, repo);
    if (request.headers.get('x-cleantake-assets') === 'manifest') {
      for (const file of config.brand.files) {
        if (file.sha256 && !file.url) delete file.content_base64;
      }
    }
    return Response.json(config, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const body = await request.json();
    const saved = await updateOrgBrand(getSql(), ctx.org_id, body);
    return jsonResponse({ brand: saved }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
