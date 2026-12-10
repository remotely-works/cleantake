import { getSql } from "@/db/client.mjs";
import { requireAuth } from "@/lib/auth.mjs";
import { upsertRepoBrand } from "@/lib/brand.mjs";
import { listOrgRepos, syncOrgRepos, updateRepoSettings } from "@/lib/repos.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    return jsonResponse({ org: ctx.org_slug, repositories: await listOrgRepos(getSql(), ctx.org_id) }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const body = await request.json();
    if (!Array.isArray(body?.repositories)) {
      return jsonResponse({ error: "repositories array is required" }, 400);
    }
    const res = await syncOrgRepos(getSql(), ctx.org_id, body.repositories);
    return jsonResponse({ ...res, repositories: await listOrgRepos(getSql(), ctx.org_id) }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: "admin" });
    const body = await request.json();
    if (!body?.repository) return jsonResponse({ error: "repository id or full_name is required" }, 400);
    const updated = await updateRepoSettings(getSql(), ctx.org_id, body.repository, body);
    if (body.brand_override) {
      await upsertRepoBrand(getSql(), ctx.org_id, updated.id, body.brand_override);
    }
    return jsonResponse({ repository: updated }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
