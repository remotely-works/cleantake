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

test('missing bridge settings cannot launch an installed local Codex', async () => {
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

test('bridge outage and quota errors make one HTTP attempt without fallback', async () => {
  for (const fetcher of [async () => { throw new Error('socket failed'); }, async () => Response.json({ error: { code: 'quota_exceeded' } }, { status: 429 })]) {
    let calls = 0;
    await assert.rejects(bridgeJSON('fixture', schema, { env: { CODEX_BRIDGE_URL: 'https://bridge.example', CODEX_BRIDGE_TOKEN: 'fixture' }, fetcher: async (...args) => { calls++; return fetcher(...args); } }), /bridge|fallback/);
    assert.equal(calls, 1);
  }
  const result = await bridgeJSON('fixture', schema, { env: { CODEX_BRIDGE_URL: 'https://bridge.example', CODEX_BRIDGE_TOKEN: 'fixture' }, fetcher: async () => Response.json({ value: { ok: true }, authentication: 'codex-chatgpt', usage: { output_tokens: 1 }, request_id: 'fixture' }) });
  assert.deepEqual(result.value, { ok: true });
});

test('hosted status is authenticated and hides upstream errors', async t => {
  let calls = 0, broken = false;
  t.mock.method(globalThis, 'fetch', async () => { calls++; if (broken) throw new Error('sensitive upstream detail'); return Response.json({ connected: true, authentication: 'codex-chatgpt', model: 'fixture-model' }); });
  const env = { RUNNER_TOKEN: 'fixture', CODEX_BRIDGE_URL: 'https://bridge.example', CODEX_BRIDGE_TOKEN: 'fixture' };
  const req = token => new Request('https://app.example/api/bridge/status', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  assert.equal((await worker.fetch(req(), env, {})).status, 401);
  assert.equal(calls, 0);
  const good = await worker.fetch(req('fixture'), env, {});
  assert.equal(good.status, 200);
  assert.equal((await good.json()).connected, true);
  broken = true;
  const bad = await worker.fetch(req('fixture'), env, {});
  assert.equal(bad.status, 503);
  assert.doesNotMatch(await bad.text(), /sensitive upstream detail/);
});

test('control page removes sign-in and visibly reports an unconfigured bridge', async () => {
  const saved = {};
  for (const key of ['CLEANTAKE_PLANNER_URL', 'CLEANTAKE_PLANNER_TOKEN', 'CODEX_BRIDGE_URL', 'CODEX_BRIDGE_TOKEN']) { saved[key] = process.env[key]; delete process.env[key]; }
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
  const runner = startRunner({ readConnection: async () => ({}), withLock: async fn => fn(), checkBridge: async () => ({ connected: false, error: 'ai-api-sub-bridge is unreachable. No local fallback is available.' }), request: async (path, body) => {
    operations.push({ path, body });
    if (path.endsWith('/lease')) return { id: 'fixture', leaseId: 'fixture', progress: 'Queued' };
    if (path.endsWith('/failed')) finished();
    return {};
  } });
  try {
    await Promise.race([done, new Promise((_, reject) => { timeout=setTimeout(() => reject(new Error('Failure was not published')), 2000); })]);
    const failure = operations.find(op => op.path.endsWith('/failed'));
    assert.match(failure.body.error, /bridge is unreachable/);
    assert.equal(failure.body.failureStage, 'Checking ai-api-sub-bridge');
    assert.equal(operations.some(op => op.path.endsWith('/complete')), false);
  } finally { clearTimeout(timeout); runner.stop(); if(previous===undefined)delete process.env.ELEVENLABS_API_KEY;else process.env.ELEVENLABS_API_KEY=previous; }
});
