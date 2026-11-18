import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { videoTiming } from '../src/video-request.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const bridgeURL = process.env.CODEX_BRIDGE_URL ?? 'http://127.0.0.1:8788';
const token = process.env.CODEX_BRIDGE_TOKEN;
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const expectedProvider = process.env.PROVE_PROVIDER ?? 'ai-api-sub-bridge';
const models = await fetch(`${bridgeURL}/v1/models`, { headers });
assert.equal(models.status, 200, 'The bridge host is not signed in to ChatGPT.');
const status = await models.json();
const unauthorized = await fetch(`${bridgeURL}/v1/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Should never reach Codex.' }] }) });
assert.equal(unauthorized.status, 401);
console.log('PASS: host uses ChatGPT; unauthenticated HTTP request rejected.');

const clientHome = await mkdtemp(join(tmpdir(), 'bridge-client-'));
// No Codex on PATH, no CODEX_HOME, and no OpenAI/API/ChatGPT tokens in the caller.
const clientEnv = { PATH: '/no-codex-installed', HOME: clientHome, BRIDGE_TOKEN: token,
  // The openrouter proof points the Worker at a closed port so the bridge is unavailable.
  ...(expectedProvider === 'openrouter' ? { BRIDGE_URL: 'http://127.0.0.1:9', OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY } : { BRIDGE_URL: bridgeURL }) };
const nonce = randomBytes(10).toString('hex');
let app;
try {
  const callerToken = randomBytes(32).toString('hex');
  app = spawn(process.execPath, ['scripts/proof/service.mjs'], {
    cwd: root, env: { ...clientEnv, APP_CALLER_TOKEN: callerToken },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const appInfo = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('CleanTake service startup timed out')), 15000);
    let output = '';
    app.stdout.on('data', chunk => { output += chunk; if (output.includes('\n')) { clearTimeout(timeout); resolve(JSON.parse(output.split('\n')[0])); } });
    app.once('error', reject); app.once('exit', code => { clearTimeout(timeout); reject(new Error(`CleanTake service exited (${code})`)); });
    app.stderr.on('data', chunk => process.stderr.write(chunk));
  });
  const context = {
    repository: 'remotely-works/cleantake', number: 1,
    title: 'Synthetic integration fixture: authenticate a private planning bridge',
    files: [{ path: 'src/bridge-proof.js', status: 'modified', patch: `@@ -1,2 +1,3 @@\n-export const authentication = "none";\n+export const authentication = "bearer";\n+export const chatgptLogin = "bridge-host-only";\n+export const proofNonce = "${nonce}";` }],
    skipped: [],
  };
  const denied = await fetch(`${appInfo.url}/api/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(context) });
  assert.equal(denied.status, 401);
  const renderer = spawn(process.execPath, ['scripts/proof/plan.mjs'], { cwd: root,
    env: { PATH: '/no-codex-installed', HOME: clientHome, CLEANTAKE_PLANNER_URL: appInfo.url, CLEANTAKE_PLANNER_TOKEN: callerToken },
    stdio: ['pipe', 'pipe', 'pipe'] });
  let rendererOutput = '', rendererErrors = '';
  renderer.stdout.on('data', chunk => { rendererOutput += chunk; });
  renderer.stderr.on('data', chunk => { rendererErrors += chunk; });
  const rendererDone = new Promise((resolve, reject) => {
    renderer.once('error', reject);
    renderer.once('close', code => code === 0 ? resolve() : reject(new Error(rendererErrors)));
  });
  renderer.stdin.end(JSON.stringify(context));
  await rendererDone;
  const rendererResult = JSON.parse(rendererOutput);
  const plan = rendererResult.hostedReceipt;
  assert.equal(rendererResult.httpStatus, 200, JSON.stringify(plan));
  assert.equal(plan.provider, expectedProvider);
  assert.equal(rendererResult.plan.scenes.length, videoTiming().scenes);
  assert.deepEqual(rendererResult.plan.scenes, plan.plan.scenes);
  assert.ok(plan.usage.completion_tokens > 0);
  const receipt = {
    verifiedAt: new Date().toISOString(), scope: `Live ${expectedProvider} inference over HTTP; CleanTake Worker handler hosted locally, not a deployed GitHub webhook or rendered video.`,
    host: status, client: { codexOnPath: false, openaiCredentialsSupplied: false },
    unauthorizedRequestStatus: unauthorized.status,
    cleantake: { httpStatus: rendererResult.httpStatus, fixture: context, result: plan,
      rendererRoutingCheck: `Actual planFilm entry point -> actual Worker handler -> ${expectedProvider} /v1/chat/completions -> live inference. Neither renderer nor Worker received OpenAI credentials or had Codex on PATH.` },
  };
  await mkdir(join(root, '../.cleantake/bridge-proof'), { recursive: true, mode: 0o700 });
  await writeFile(join(root, '../.cleantake/bridge-proof/receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify({ proof: 'PASS', provider: plan.provider, skipped: plan.skipped, model: plan.model, scenes: plan.plan.scenes.length, usage: plan.usage, receipt: join(root, '../.cleantake/bridge-proof/receipt.json') }, null, 2));
} finally {
  if (app && app.exitCode === null) { const exited = new Promise(resolve => app.once('exit', resolve)); app.kill('SIGTERM'); await exited; }
  await rm(clientHome, { recursive: true, force: true });
}
