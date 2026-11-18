import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { bridgeConfiguration, bridgeJSON, bridgeStatus } from '../lib/bridge.mjs';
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
    assert.throws(() => bridgeConfiguration({ CLEANTAKE_PLANNER_URL: 'https://app.example', CODEX_BRIDGE_URL: 'https://bridge.example', CODEX_BRIDGE_TOKEN: 'fixture' }), /together/);
    assert.equal((await bridgeStatus({ env: {} })).connected, false);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

const bridgeEnv = { CODEX_BRIDGE_URL: 'https://bridge.example/ai-bridge', CODEX_BRIDGE_TOKEN: 'bridge-key' };
const bothEnv = { ...bridgeEnv, OPENROUTER_API_KEY: 'openrouter-key' };
const completion = model => Response.json({ id: 'chatcmpl-fixture', object: 'chat.completion', model, choices: [{ index: 0, message: { role: 'assistant', content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
function providers(bridge) {
  const calls = [];
  return { calls, fetcher: async (url, options) => {
    const target = String(url);
    calls.push(target);
    if (target.startsWith('https://openrouter.ai/api/v1/chat/completions')) {
      const body = JSON.parse(options.body);
      assert.equal(options.headers.Authorization, 'Bearer openrouter-key');
      assert.equal(body.model, 'anthropic/claude-haiku-5.5');
      assert.deepEqual(body.provider, { zdr: true, data_collection: 'deny', require_parameters: true });
      assert.deepEqual(body.response_format.json_schema.schema, schema);
      return completion(body.model);
    }
    assert.ok(target.startsWith('https://bridge.example/ai-bridge/v1/'), target);
    assert.equal(options.headers.Authorization, 'Bearer bridge-key');
    return bridge(target, options);
  } };
}

test('an unavailable bridge falls back to OpenRouter once with zero data retention', async () => {
  for (const bridge of [
    async () => { throw new Error('socket failed'); },
    async () => Response.json({ error: { code: 'chatgpt_login_required' } }, { status: 503 }),
    async url => url.endsWith('/models') ? Response.json({ object: 'list', data: [] }) : Response.json({ error: { code: 'subscription_limit' } }, { status: 429 }),
    async url => url.endsWith('/models') ? Response.json({ object: 'list', data: [] }) : Response.json({ error: { code: 'codex_failed' } }, { status: 502 }),
  ]) {
    const { calls, fetcher } = providers(bridge);
    const result = await bridgeJSON('fixture', schema, { env: bothEnv, fetcher });
    assert.deepEqual(result.value, { ok: true });
    assert.equal(result.provider, 'openrouter'); assert.equal(result.model, 'anthropic/claude-haiku-5.5');
    assert.equal(result.skipped.length, 1); assert.equal(result.skipped[0].provider, 'ai-api-sub-bridge');
    assert.equal(calls.filter(url => url.includes('openrouter')).length, 1);
  }
});

test('a healthy bridge plans without OpenRouter, and request errors never fall back', async () => {
  const healthy = providers(async (url, options) => {
    if (url.endsWith('/models')) return Response.json({ object: 'list', data: [{ id: 'gpt-6.1-sol' }] });
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'gpt-6.1-sol'); assert.equal(body.reasoning_effort, 'medium'); assert.equal(body.provider, undefined);
    return completion(body.model);
  });
  const result = await bridgeJSON('fixture', schema, { env: bothEnv, fetcher: healthy.fetcher });
  assert.equal(result.provider, 'ai-api-sub-bridge'); assert.equal(result.model, 'gpt-6.1-sol'); assert.deepEqual(result.skipped, []);
  assert.deepEqual(healthy.calls, ['https://bridge.example/ai-bridge/v1/models', 'https://bridge.example/ai-bridge/v1/chat/completions']);
  const invalid = providers(async url => url.endsWith('/models') ? Response.json({ object: 'list', data: [] }) : Response.json({ error: { code: 'invalid_messages', message: 'sensitive prompt' } }, { status: 400 }));
  await assert.rejects(bridgeJSON('fixture', schema, { env: bothEnv, fetcher: invalid.fetcher }), error => /HTTP 400, invalid_messages/.test(error.message) && !error.message.includes('sensitive'));
  assert.equal(invalid.calls.some(url => url.includes('openrouter')), false);
  const alone = providers(async () => { throw new Error('socket failed'); });
  await assert.rejects(bridgeJSON('fixture', schema, { env: bridgeEnv, fetcher: alone.fetcher }), /unreachable/);
  assert.deepEqual(alone.calls, ['https://bridge.example/ai-bridge/v1/chat/completions']);
});

test('hosted status is authenticated, reports the fallback, and hides upstream errors', async t => {
  let calls = 0, broken = false;
  t.mock.method(globalThis, 'fetch', async () => { calls++; if (broken) throw new Error('sensitive upstream detail'); return Response.json({ object: 'list', data: [{ id: 'gpt-6.1-sol' }] }); });
  const env = { RUNNER_TOKEN: 'fixture', ...bridgeEnv };
  const req = token => new Request('https://app.example/api/bridge/status', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await worker.fetch(req(), env, {})).status, 401);
  assert.equal(calls, 0);
  const good = await (await worker.fetch(req('fixture'), env, {})).json();
  assert.deepEqual([good.connected, good.provider, good.model], [true, 'ai-api-sub-bridge', 'gpt-6.1-sol']);
  broken = true;
  const bad = await worker.fetch(req('fixture'), env, {});
  const text = await bad.text();
  assert.equal(JSON.parse(text).connected, false);
  assert.doesNotMatch(text, /sensitive upstream detail/);
  const fallback = await (await worker.fetch(req('fixture'), { ...env, OPENROUTER_API_KEY: 'openrouter-key' }, {})).json();
  assert.deepEqual([fallback.connected, fallback.provider, fallback.model], [true, 'openrouter', 'anthropic/claude-haiku-5.5']);
  assert.equal(fallback.providers[0].available, false);
});

test('control page removes sign-in and visibly reports an unconfigured bridge', async () => {
  const saved = {};
  for (const key of ['CLEANTAKE_PLANNER_URL', 'CLEANTAKE_PLANNER_TOKEN', 'CODEX_BRIDGE_URL', 'CODEX_BRIDGE_TOKEN', 'OPENROUTER_API_KEY']) { saved[key] = process.env[key]; delete process.env[key]; }
  const control = await startControl({ port: 0 });
  try {
    const base = `http://127.0.0.1:${control.server.address().port}`;
    assert.doesNotMatch(await (await fetch(base)).text(), /Sign in with ChatGPT|id="login"|login-link/);
    const state = await (await fetch(base+'/api/status')).json();
    assert.equal(state.bridge.connected, false);
    assert.match(state.bridge.error, /not configured/);
    assert.equal(Object.hasOwn(state, 'login'), false);
    const removed = await fetch(base+'/api/login', { method: 'POST' });
    assert.equal(removed.status, 410);
    assert.match(await removed.text(), /removed/);
  } finally {
    await new Promise(resolve => control.server.close(resolve));
    for (const [key,value] of Object.entries(saved)) { if (value===undefined) delete process.env[key]; else process.env[key]=value; }
  }
});

test('queued bridge failures are published before planning or paid narration', async t => {
  const previous = process.env.ELEVENLABS_API_KEY;
  process.env.ELEVENLABS_API_KEY = 'fixture';
  t.mock.method(console, 'error', () => {});
  const operations = [];
  let finished, timeout;
  const done = new Promise(resolve => { finished = resolve; });
  const runner = startRunner({ readConnection: async () => ({}), withLock: async fn => fn(), checkBridge: async () => ({ connected: false, error: 'No planning provider is available: ai-api-sub-bridge is unreachable.' }), request: async (path, body) => {
    operations.push({ path, body });
    if (path.endsWith('/lease')) return { id: 'fixture', leaseId: 'fixture', progress: 'Queued' };
    if (path.endsWith('/failed')) finished();
    return {};
  } });
  try {
    await Promise.race([done, new Promise((_, reject) => { timeout=setTimeout(() => reject(new Error('Failure was not published')), 2000); })]);
    const failure = operations.find(op => op.path.endsWith('/failed'));
    assert.match(failure.body.error, /No planning provider is available/);
    assert.equal(failure.body.failureStage, 'Checking planning providers');
    assert.equal(operations.some(op => op.path.endsWith('/complete')), false);
  } finally { clearTimeout(timeout); runner.stop(); if(previous===undefined)delete process.env.ELEVENLABS_API_KEY;else process.env.ELEVENLABS_API_KEY=previous; }
});
