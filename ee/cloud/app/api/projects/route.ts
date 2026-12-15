import { getSql } from '@/db/client.mjs';
import { requireAuth } from '@/lib/auth.mjs';
import { errorResponse } from '@/lib/http.mjs';
import { downloadSource, finishUpload, getCut, uploadPart } from '@/lib/projects.mjs';

const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET(request: Request) {
  try {
    const ctx = await requireAuth(request, { minRole: 'creator' });
    const query = new URL(request.url).searchParams;
    const sql = getSql();
    const cut = await getCut(sql, ctx, query.get('id') || '');
    if (query.has('download')) return await downloadSource(ctx, cut, request);
    const notes = await sql`SELECT timestamp_seconds, body FROM review_comments WHERE render_job_id = ${cut.id} AND NOT resolved ORDER BY timestamp_seconds`;
    return Response.json({ id: cut.id, project: cut.batch_id, title: cut.audit_json.title, version: cut.audit_json.version,
      command: cut.audit_json.command, sha256: cut.source_sha256, transfer: cut.audit_json.transfer, notes }, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const browser = request.headers.get('sec-fetch-site') === 'same-origin' && request.headers.get('x-cleantake-org');
    if (!browser && !/^Bearer \S+$/.test(request.headers.get('authorization') || '')) {
      return Response.json({ error: 'Invalid origin.' }, { status: 403 });
    }
    const ctx = { ...await requireAuth(request, { minRole: 'creator' }), upload: request.headers.get('x-cleantake-upload') };
    const hash = new URL(request.url).searchParams.get('part');
    const size = Number(request.headers.get('content-length'));
    if (!Number.isSafeInteger(size) || size <= 0 || size > (hash ? 3 * 1024 * 1024 : 32768)) return new Response(null, { status: 413 });
    if (hash) {
      await uploadPart(ctx, hash, Buffer.from(await request.arrayBuffer()));
      return new Response(null, { status: 204 });
    }
    const data = await request.json();
    if (!data || typeof data !== 'object' || (browser && !data.restore)) return new Response(null, { status: 400 });
    const cut = await finishUpload(getSql(), ctx, data);
    return Response.json({ ...cut, review: `/${ctx.org_slug}/reviews/${cut.project}` }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
