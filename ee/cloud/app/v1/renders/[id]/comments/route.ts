import { getSql } from "@/db/client.mjs";
import { newId, requireAuth } from "@/lib/auth.mjs";
import { errorResponse, jsonResponse } from "@/lib/http.mjs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const comments = await getSql()`SELECT * FROM review_comments WHERE render_job_id = ${id} ORDER BY timestamp_seconds ASC, created_at ASC`;
    return jsonResponse({ comments }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(request, { minRole: "reviewer" });
    const { id } = await context.params;
    const body = await request.json();
    const text = String(body?.body || "").trim();
    if (!text) return jsonResponse({ error: "body is required" }, 400);
    const [comment] = await getSql()`
      INSERT INTO review_comments (id, render_job_id, author_user_id, author_name, timestamp_seconds, body)
      VALUES (${newId("rc")}, ${id}, ${ctx.user_id}, ${ctx.user_name || ctx.email}, ${Number(body.timestamp_seconds) || 0}, ${text})
      RETURNING *
    `;
    return jsonResponse({ comment }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
