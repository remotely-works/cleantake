import { timingSafeEqual } from 'node:crypto';
import { completeJSON, planningProviders, planningStatus } from './planning-providers.mjs';
import { filmRequest, validateFilm } from './film-plan.mjs';
import { normalizeRequest } from './video-request.mjs';

/** Private hosted planning API. Tries ai-api-sub-bridge, then OpenRouter when the bridge is unavailable. */
export async function plannerAPI(request, env) {
  const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!env.RUNNER_TOKEN) return json({ error: 'Planner authentication is not configured.' }, 503);
  const supplied = Buffer.from(request.headers.get('authorization') ?? ''), expected = Buffer.from(`Bearer ${env.RUNNER_TOKEN}`);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return json({ error: 'Unauthorized.' }, 401);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  if (!planningProviders(env).length) return json({ error: 'No planning provider is configured.' }, 503);
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return json({ error: 'Use application/json.' }, 415);
  let context;
  try {
    const reader = request.body?.getReader();
    const chunks = []; let bytes = 0;
    if (!reader) return json({ error: 'Supply PR context.' }, 400);
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 64000) { await reader.cancel(); return json({ error: 'PR context exceeds 64 KB.' }, 413); }
      chunks.push(Buffer.from(value));
    }
    context = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch { return json({ error: 'Invalid JSON.' }, 400); }
  const allowed = (env.ALLOWED_REPOSITORIES ?? '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  if (typeof context?.repository !== 'string' || !allowed.includes(context.repository.toLowerCase())) return json({ error: 'Repository is not enabled.' }, 403);
  if (!Number.isSafeInteger(context.number) || context.number < 1 || typeof context.title !== 'string'
    || !Array.isArray(context.skipped) || !Array.isArray(context.files) || !context.files.length || context.files.length > 60
    || context.files.some(file => typeof file?.path !== 'string' || typeof file.patch !== 'string')) return json({ error: 'Invalid PR context.' }, 400);
  try { context.videoRequest = normalizeRequest(context.videoRequest); }
  catch (error) { return json({ error: error.message }, 400); }
  let stage = 'request';
  try {
    const { prompt, schema } = filmRequest(context);
    stage = 'provider';
    const result = await completeJSON(prompt, schema, env, { log: event => console.warn(JSON.stringify(event)) });
    stage = 'validation';
    return json({ plan: validateFilm(context, result.value), usage: result.usage, provider: result.provider, model: result.model, requestId: result.requestId, skipped: result.skipped });
  } catch (error) {
    const detail = error?.name === 'ChatAPIError' ? error.message : 'Request could not complete.';
    console.warn(JSON.stringify({ event: 'planner_failed', stage, detail }));
    // No upstream bodies, prompts, machine paths, or secrets in public errors.
    return json({ error: 'Planning failed. Check provider availability, usage limits, and the PR evidence.' }, 502);
  }
}

export async function bridgeStatusAPI(request, env) {
  const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!env.RUNNER_TOKEN) return json({ error: 'Runner authentication is not configured.' }, 503);
  const supplied = Buffer.from(request.headers.get('authorization') ?? ''), expected = Buffer.from(`Bearer ${env.RUNNER_TOKEN}`);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return json({ error: 'Unauthorized.' }, 401);
  if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
  return json(await planningStatus(env));
}
