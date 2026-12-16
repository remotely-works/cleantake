import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, chmod, access, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { requestMessage } from '../src/openrouter.mjs';
import { requestJSON } from '../src/bridge.mjs';
import { planFilm } from '../lib/film-plan.mjs';
import { Renderer } from '../src/renderer.mjs';
import { videoAPI } from '../src/video-api.mjs';
const exec = promisify(execFile);
const messages = [{ role: "user", content: "fixture" }];
const tools = [{ type: "function", function: { name: "read_patch" } }];
const env = { OPENROUTER_API_KEY: 'openrouter-key' };
const completion = Response.json({ id: 'gen-fixture', model: 'anthropic/claude-opus-5.5', choices: [{ message: { role: 'assistant', content: '{"ok":true}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });

test('missing planning settings cannot launch an installed local Codex', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'cleantake-no-local-auth-'));
  const marker = join(folder, 'codex-started');
  try {
    await writeFile(join(folder, 'codex'), `#!/bin/sh\nprintf started > '${marker}'\nexit 0\n`);
    await chmod(join(folder, 'codex'), 0o700);
    const module = new URL('../lib/film-plan.mjs', import.meta.url).href;
    const context = { repository: 'remotely-works/cleantake', number: 1, title: 'Fixture', skipped: [], files: [{ path: 'a.js', patch: '+const ready = true;' }] };
    const code = `const {planFilm}=await import(${JSON.stringify(module)});try{await planFilm(${JSON.stringify(context)});process.exit(2)}catch(e){if(!e.message.includes('OPENROUTER_API_KEY'))throw e;console.log(e.message)}`;
    const cache = process.env.XDG_CACHE_HOME || join(homedir(), '.cache');
    const result = await exec(process.execPath, ['--input-type=module', '-e', code], { env: { PATH: folder, HOME: folder, CODEX_HOME: folder, XDG_CACHE_HOME: cache } });
    assert.match(result.stdout, /Planning is not configured/);
    await assert.rejects(access(marker));
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('the OpenRouter fallback uses native tools and zero data retention', async () => {
  let calls = 0;
  const result = await requestMessage(messages, tools, env, { fetcher: async (url, options) => {
    calls++;
    assert.equal(String(url), 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer openrouter-key');
    assert.equal(options.redirect, 'manual');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'anthropic/claude-opus-5.5'); assert.equal(body.reasoning_effort, 'medium');
    assert.deepEqual(body.provider, { zdr: true, data_collection: 'deny', require_parameters: true });
    assert.deepEqual(body.messages, messages); assert.deepEqual(body.tools, tools);
    return completion.clone();
  } });
  assert.deepEqual(JSON.parse(result.message.content), { ok: true });
  assert.deepEqual([result.provider, result.model, calls], ['openrouter', 'anthropic/claude-opus-5.5', 1]);
});

test('OpenRouter failures never expose upstream text', async () => {
  await assert.rejects(requestMessage(messages, tools, env, { fetcher: async () => { throw new Error('socket failed: secret'); } }), error => /unreachable/.test(error.message) && !error.message.includes('secret'));
  await assert.rejects(requestMessage(messages, tools, env, { fetcher: async () => Response.json({ error: { code: 400, message: 'sensitive prompt' } }, { status: 400 }) }),
    error => /HTTP 400, 400/.test(error.message) && !error.message.includes('sensitive'));
  await assert.rejects(requestMessage(messages, tools, {}, { fetcher: async () => completion.clone() }), /OPENROUTER_API_KEY/);
});

const bridgeEnv = { BRIDGE_URL: 'https://mini.example/ai-bridge', BRIDGE_TOKEN: 'bridge-token' };
const receipt = value => Response.json({ value, usage: { input_tokens: 2, output_tokens: 3 }, authentication: 'claude-code-subscription', model: 'claude-opus-5-5', request_id: 'bridge-fixture' });
const film = { title: 'Ready', subtitle: 'A change', limitations: [], scenes: [{ html: '<div>It works</div>', narration: 'The flag is now on.', evidencePath: 'a.js', addedLine: 'const ready = true;' }] };
const prContext = { repository: 'remotely-works/cleantake', number: 1, title: 'Fixture', skipped: [], files: [{ path: 'a.js', patch: '+const ready = true;' }] };

test('the bridge asks Claude on the subscription, waits while busy and rejects other receipts', async () => {
  const schema = { type: 'object' };
  const waits = [];
  let calls = 0;
  const result = await requestJSON('fixture', schema, bridgeEnv, { wait: async ms => { waits.push(ms); }, fetcher: async (url, options) => {
    assert.equal(String(url), 'https://mini.example/ai-bridge/ask');
    assert.equal(options.headers.Authorization, 'Bearer bridge-token');
    assert.equal(options.redirect, 'manual');
    assert.deepEqual(JSON.parse(options.body), { provider: 'claude', prompt: 'fixture', schema, reasoning_effort: 'medium' });
    return calls++ ? receipt({ ok: true }) : Response.json({ error: { code: 'busy', message: 'A request is running.' } }, { status: 429 });
  } });
  assert.deepEqual([result.value, result.model, result.requestId, calls, waits], [{ ok: true }, 'claude-opus-5-5', 'bridge-fixture', 2, [5000]]);
  const rejects = (response, pattern, env = bridgeEnv) => assert.rejects(requestJSON('fixture', schema, env, { fetcher: async () => response }),
    error => error.code === 'bridge_unavailable' && pattern.test(error.message) && !error.message.includes('sensitive'));
  await rejects(Response.json({ error: { code: 'claude_login_required', message: 'sensitive detail' } }, { status: 503 }), /HTTP 503, claude_login_required/);
  await rejects(Response.json({ value: {}, usage: {}, authentication: 'codex-chatgpt', model: 'claude-opus-5-5' }), /invalid subscription receipt/);
  await rejects(Response.json({ value: {}, usage: {}, authentication: 'claude-code-subscription', model: 'claude-haiku-5-5' }), /invalid subscription receipt/);
  await rejects(receipt({}), /HTTPS/, { ...bridgeEnv, BRIDGE_URL: 'http://mini.example' });
  await rejects(receipt({}), /BRIDGE_URL/, {});
});

test('the bridge planner reads patches across turns before it submits the film', async () => {
  const prompts = [];
  const largePR = { ...prContext, files: [...prContext.files, { path: 'large.js', patch: '+' + 'x'.repeat(100000) }] };
  const plan = await planFilm(largePR, { env: bridgeEnv, fetcher: async (_url, options) => {
    const body = JSON.parse(options.body);
    prompts.push(body.prompt);
    assert.deepEqual(body.schema.required, ['reads']);
    return receipt(prompts.length === 2 ? { reads: [{ path: 'a.js' }, { path: 'missing.js' }] } : { reads: [], film });
  } });
  assert.doesNotMatch(prompts[0], /const ready = true/);
  assert.match(prompts[1], /Correct the film data: Read the patch for each cited evidencePath/);
  assert.match(prompts[2], /Patch \{"path":"a.js"\}:\n\+const ready = true;/);
  assert.match(prompts[2], /Patch \{"path":"missing.js"\}:\nChoose a path from the available patches\./);
  assert.deepEqual(plan.planning, { provider: 'ai-api-sub-bridge', model: 'claude-opus-5-5', requestId: 'bridge-fixture', inspectedFiles: 1, changedFiles: 2 });
  assert.deepEqual(plan.usage, { prompt_tokens: 6, completion_tokens: 9 });
});

test('OpenRouter plans only when the bridge fails, and only with its key', async t => {
  t.mock.method(console, 'error', () => {});
  const hosts = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    hosts.push(new URL(url).hostname);
    if (hosts.at(-1) === 'mini.example') return Response.json({ error: { code: 'claude_login_required' } }, { status: 503 });
    assert.match(body.messages[0].content, /const ready = true/);
    assert.deepEqual(body.tools.map(tool => tool.function.name), ['finish_film']);
    return Response.json({ id: 'gen-fixture', model: 'anthropic/claude-opus-5.5', choices: [{ message: { role: 'assistant', tool_calls: [{ id: 'film', type: 'function', function: { name: 'finish_film', arguments: JSON.stringify(film) } }] } }] });
  };
  const plan = await planFilm(prContext, { env: { ...bridgeEnv, OPENROUTER_API_KEY: 'openrouter-key' }, fetcher });
  assert.deepEqual(hosts, ['mini.example', 'openrouter.ai']);
  assert.deepEqual([plan.planning.provider, plan.planning.model], ['openrouter', 'anthropic/claude-opus-5.5']);
  await assert.rejects(planFilm(prContext, { env: bridgeEnv, fetcher }), /HTTP 503, claude_login_required/);
});

test('the Worker forwards planning requests to the bridge only for a running job, with the bridge token', async () => {
  const id = 'a'.repeat(64);
  const forwarded = [];
  const jobs = { idFromName: value => value, get: () => ({ fetch: async () => Response.json({ id, status: 'running', renderSecretHash: createHash('sha256').update('render-secret').digest('hex') }) }) };
  const bridge = { fetch: async (url, options) => { forwarded.push([String(url), options.headers.Authorization, await new Response(options.body).text()]); return receipt({ ok: true }); } };
  const ask = (secret, env) => videoAPI(new Request(`https://app.example/api/jobs/${id}/bridge/ask`, { method: 'POST', headers: { Authorization: `Bearer ${secret}` }, body: '{"prompt":"fixture"}' }), { VIDEO_JOBS: jobs, ...env });
  const configured = { BRIDGE: bridge, BRIDGE_TOKEN: 'bridge-token' };
  assert.equal((await ask('another-job', configured)).status, 401);
  assert.deepEqual((await (await ask('render-secret', configured)).json()).value, { ok: true });
  assert.deepEqual(forwarded, [['http://127.0.0.1:8788/ask', 'Bearer bridge-token', '{"prompt":"fixture"}']]);
  assert.equal((await ask('render-secret', { BRIDGE_TOKEN: 'bridge-token' })).status, 503);
  assert.equal((await ask('render-secret', { ...configured, BRIDGE: { fetch: async () => { throw new Error('offline'); } } })).status, 502);
});

function rendererFixture(start) {
  const storage = new Map(), started = [], alarms = [];
  const ctx = {
    storage: {
      get: async key => storage.get(key),
      put: async (key, value) => { if (typeof key === 'object') for (const [k, v] of Object.entries(key)) storage.set(k, v); else storage.set(key, value); },
      setAlarm: async time => { alarms.push(time); },
    },
    waitUntil: () => {},
    container: { running: false, start: options => { start(options); started.push(options); }, setInactivityTimeout: async () => {}, monitor: () => new Promise(() => {}) },
  };
  const env = {
    PUBLIC_ORIGIN: 'https://app.example', BRIDGE: {}, BRIDGE_TOKEN: 'bridge-token', OPENROUTER_API_KEY: 'openrouter-key', ELEVENLABS_API_KEY: 'voice-key', CLOUD_APP_ID: '1',
    CLOUD_JOB_URL: 'https://cloud.example/v1/renders/github', CLOUD_SYNC_SECRET: 'fixture',
  };
  return { renderer: new Renderer(ctx, env), started, alarms, storage };
}
const job = { id: 'a'.repeat(64), repository: 'remotely-works/cleantake', repositoryId: 2, installationId: 3, number: 55, headSha: 'b'.repeat(40), request: {}, profile: { duration: 30 } };
const startRequest = () => new Request('https://renderer.internal/start', { method: 'POST', body: JSON.stringify({ ...job, renderSecret: 'render-secret' }) });

test('each job starts its own container with a read-only GitHub token and only its keys', async t => {
  const tokens = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://cloud.example/v1/renders/github/token');
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    tokens.push(JSON.parse(options.body));
    return Response.json({ token: 'installation-token' }, { status: 201 });
  });
  const { renderer, started, alarms } = rendererFixture(() => {});
  assert.deepEqual(await (await renderer.fetch(startRequest())).json(), { renderer: 'started' });
  assert.deepEqual(tokens, [{ repository: job.repository, repositoryId: 2, installationId: 3, access: 'read' }]);
  assert.deepEqual(started[0].entrypoint, ['node', 'github-app/scripts/render-job.mjs']);
  assert.equal(started[0].enableInternet, true);
  assert.deepEqual(Object.keys(started[0].env).sort(), ['BRIDGE_TOKEN', 'BRIDGE_URL', 'CLEANTAKE_WORKER_URL', 'ELEVENLABS_API_KEY', 'GH_TOKEN', 'JOB', 'OPENROUTER_API_KEY', 'RENDER_SECRET']);
  assert.equal(started[0].env.GH_TOKEN, 'installation-token');
  assert.deepEqual([started[0].env.BRIDGE_URL, started[0].env.BRIDGE_TOKEN], [`https://app.example/api/jobs/${job.id}/bridge`, 'render-secret']);
  assert.equal(JSON.parse(started[0].env.JOB).id, job.id);
  assert.equal(alarms.length, 1);
  assert.deepEqual(await (await renderer.fetch(startRequest())).json(), { renderer: 'running' });
});

test('a failed container start retries after 30 seconds', async t => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async () => Response.json({ token: 'installation-token' }, { status: 201 }));
  const { renderer, alarms, storage } = rendererFixture(() => { throw new Error('There is no container instance that can be provided'); });
  const before = Date.now();
  assert.deepEqual(await (await renderer.fetch(startRequest())).json(), { renderer: 'retrying' });
  assert.ok(alarms[0] >= before + 30000 && alarms[0] < before + 31000);
  assert.equal(storage.get('startedAt'), undefined);
  assert.equal(storage.get('starts'), 1);
});
