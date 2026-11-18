import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { planJSON, plannerConfiguration, plannerStatus } from '../lib/planner.mjs';
import { startControl } from '../lib/control.mjs';
import { startRunner } from '../lib/runner.mjs';
import worker from '../src/worker.js';
const exec = promisify(execFile);
const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false };

test('missing planning settings cannot launch an installed local Codex', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'cleantake-no-local-auth-'));
  const marker = join(folder, 'codex-started');
  try {
    await writeFile(join(folder, 'codex'), `#!/bin/sh\nprintf started > '${marker}'\nexit 0\n`);
    await chmod(join(folder, 'codex'), 0o700);
    const module = new URL('../lib/film-plan.mjs', import.meta.url).href;
    const code = `const {planFilm}=await import(${JSON.stringify(module)});try{await planFilm({});process.exit(2)}catch(e){if(!e.message.includes('not configured'))throw e;console.log(e.message)}`;
    const result = await exec(process.execPath, ['--input-type=module', '-e', code], { env: { PATH: folder, HOME: folder, CODEX_HOME: folder } });
    assert.match(result.stdout, /Local ChatGPT sign-in is not supported/);
    await assert.rejects(access(marker));
    assert.throws(() => plannerConfiguration({ CLEANTAKE_PLANNER_URL: 'https://app.example', OPENROUTER_API_KEY: 'fixture' }), /together/);
    assert.equal((await plannerStatus({ env: {} })).connected, false);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

const env = { OPENROUTER_API_KEY: 'openrouter-key' };
const completion = Response.json({ id: 'gen-fixture', model: 'anthropic/claude-haiku-5.5', choices: [{ message: { role: 'assistant', content: '{"ok":true}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });

test('planning calls OpenRouter once with the schema and zero data retention', async () => {
  let calls = 0;
  const result = await planJSON('fixture', schema, { env, fetcher: async (url, options) => {
    calls++;
    assert.equal(String(url), 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer openrouter-key');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'anthropic/claude-haiku-5.5'); assert.equal(body.reasoning_effort, 'medium');
    assert.deepEqual(body.provider, { zdr: true, data_collection: 'deny', require_parameters: true });
    assert.deepEqual(body.response_format.json_schema.schema, schema);
    return completion.clone();
  } });
  assert.deepEqual(result.value, { ok: true });
  assert.deepEqual([result.provider, result.model, calls], ['openrouter', 'anthropic/claude-haiku-5.5', 1]);
});

test('OpenRouter failures never expose upstream text', async () => {
  await assert.rejects(planJSON('fixture', schema, { env, fetcher: async () => { throw new Error('socket failed: secret'); } }), error => /unreachable/.test(error.message) && !error.message.includes('secret'));
  await assert.rejects(planJSON('fixture', schema, { env, fetcher: async () => Response.json({ error: { code: 400, message: 'sensitive prompt' } }, { status: 400 }) }),
    error => /HTTP 400, 400/.test(error.message) && !error.message.includes('sensitive'));
  await assert.rejects(planJSON('fixture', schema, { env: {}, fetcher: async () => completion.clone() }), /OPENROUTER_API_KEY/);
});

test('hosted planner status is authenticated and reports OpenRouter', async () => {
  const req = token => new Request('https://app.example/api/planner/status', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await worker.fetch(req(), { RUNNER_TOKEN: 'fixture', ...env }, {})).status, 401);
  assert.deepEqual(await (await worker.fetch(req('fixture'), { RUNNER_TOKEN: 'fixture', ...env }, {})).json(), { connected: true, provider: 'openrouter', model: 'anthropic/claude-haiku-5.5' });
  assert.equal((await (await worker.fetch(req('fixture'), { RUNNER_TOKEN: 'fixture' }, {})).json()).connected, false);
});

test('control page removes sign-in and visibly reports unconfigured planning', async () => {
  const saved = {};
  for (const key of ['CLEANTAKE_PLANNER_URL', 'CLEANTAKE_PLANNER_TOKEN', 'OPENROUTER_API_KEY']) { saved[key] = process.env[key]; delete process.env[key]; }
  const control = await startControl({ port: 0 });
  try {
    const base = `http://127.0.0.1:${control.server.address().port}`;
    assert.doesNotMatch(await (await fetch(base)).text(), /Sign in with ChatGPT|id="login"|login-link/);
    const state = await (await fetch(base+'/api/status')).json();
    assert.equal(state.planner.connected, false);
    assert.match(state.planner.error, /not configured/);
    assert.equal(Object.hasOwn(state, 'login'), false);
    const removed = await fetch(base+'/api/login', { method: 'POST' });
    assert.equal(removed.status, 410);
    assert.match(await removed.text(), /removed/);
  } finally {
    await new Promise(resolve => control.server.close(resolve));
    for (const [key,value] of Object.entries(saved)) { if (value===undefined) delete process.env[key]; else process.env[key]=value; }
  }
});

test('queued planning failures are published before paid narration', async t => {
  const previous = process.env.ELEVENLABS_API_KEY;
  process.env.ELEVENLABS_API_KEY = 'fixture';
  t.mock.method(console, 'error', () => {});
  const operations = [];
  let finished, timeout;
  const done = new Promise(resolve => { finished = resolve; });
  const runner = startRunner({ readConnection: async () => ({}), withLock: async fn => fn(), checkPlanner: async () => ({ connected: false, error: 'Planning is not configured. Set OPENROUTER_API_KEY.' }), request: async (path, body) => {
    operations.push({ path, body });
    if (path.endsWith('/lease')) return { id: 'fixture', leaseId: 'fixture', progress: 'Queued' };
    if (path.endsWith('/failed')) finished();
    return {};
  } });
  try {
    await Promise.race([done, new Promise((_, reject) => { timeout=setTimeout(() => reject(new Error('Failure was not published')), 2000); })]);
    const failure = operations.find(op => op.path.endsWith('/failed'));
    assert.match(failure.body.error, /Planning is not configured/);
    assert.equal(failure.body.failureStage, 'Checking planning providers');
    assert.equal(operations.some(op => op.path.endsWith('/complete')), false);
  } finally { clearTimeout(timeout); runner.stop(); if(previous===undefined)delete process.env.ELEVENLABS_API_KEY;else process.env.ELEVENLABS_API_KEY=previous; }
});
