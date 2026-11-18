import test from 'node:test';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import { requestFilmPlan } from '../src/planning-providers.mjs';
import worker from '../src/worker.js';
import { filmSchema, validateFilm } from '../src/film-plan.mjs';
import { sceneShot, callToAction } from '../lib/composition.mjs';
import { boundContext } from '../src/pr-evidence.mjs';

test('hosted Worker route requires authentication and preserves repository allowlist', async () => {
  const env = { RUNNER_TOKEN: 'test-token', CODEX_BRIDGE_URL: 'https://example.com', CODEX_BRIDGE_TOKEN: 'secret', ALLOWED_REPOSITORIES: 'remotely-works/cleantake' };
  const request = (context, token) => new Request('https://app.example/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(context) });
  assert.equal((await worker.fetch(request({}, null), env, {})).status, 401);
  assert.equal((await worker.fetch(request({ repository: 'other/repo' }, 'test-token'), env, {})).status, 403);
  assert.equal((await worker.fetch(request({ repository: 'remotely-works/cleantake', files: [] }, 'test-token'), env, {})).status, 400);
});

test('large PRs retain whole source patches within budget and disclose every omission', () => {
  const small = { path: 'src/ready.js', patch: '+const ready = true;' };
  const large = { path: 'README.md', patch: '+' + '文'.repeat(2000) };
  const context = { files: [large, small], skipped: [{ path: '.env', reason: 'credential file excluded' }] };
  const bounded = boundContext(context, 600);
  assert.ok(new TextEncoder().encode(JSON.stringify(bounded)).length <= 600);
  assert.deepEqual(bounded.files, [small]);
  assert.deepEqual(bounded.skipped.map(item => item.path), ['.env', 'README.md']);
  assert.equal(context.files.length, 2);
  assert.throws(() => boundContext({ files: [large], skipped: [] }, 600), /No complete PR patch/);
});

test('bridge plans retain removed and added evidence for PR shots and the update end card', () => {
  const context = { videoRequest: { duration: 60 }, repository: 'remotely-works/cleantake', files: [{ path: 'src/test.js', patch: '--- a/src/test.js\n+++ b/src/test.js\n-const ready = false;\n+const ready = true;' }] };
  const scene = { headline: 'Change', message: 'Ready', narration: Array(22).fill('word').join(' '), evidencePath: 'src/test.js', codeQuote: '', removedLine: 'const ready = false;', addedLine: 'const ready = true;' };
  const plan = { title: 'Test', subtitle: 'Fixture', limitations: [], scenes: Array.from({ length: 5 }, () => ({ ...scene })) };
  const variant = filmSchema(context).properties.scenes.items.anyOf[0];
  assert.deepEqual(variant.properties.removedLine.enum, ['', scene.removedLine]);
  assert.deepEqual(variant.properties.addedLine.enum, ['', scene.addedLine]);
  assert.equal(validateFilm(context, plan), plan);
  assert.equal(sceneShot(scene), 'diff');
  assert.equal(callToAction(context).kind, 'update');
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, removedLine: scene.addedLine })) }), /not removed/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, addedLine: scene.removedLine })) }), /not added/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(({ removedLine, ...s }) => s) }), /5-scene/);
});

test('hosted planner client never needs a ChatGPT credential', async () => {
  const result = await requestFilmPlan({ repository: 'remotely-works/cleantake' }, {
    url: 'https://cleantake.example', token: 'application-token', fetcher: async (url, options) => {
      assert.equal(String(url), 'https://cleantake.example/api/plan');
      assert.equal(options.headers.Authorization, 'Bearer application-token');
      return Response.json({ plan: { scenes: [] }, provider: 'openrouter', model: 'anthropic/claude-haiku-5.5', usage: { completion_tokens: 1 } });
    },
  });
  assert.equal(result.provider, 'openrouter');
  await assert.rejects(requestFilmPlan({}, { url: 'https://cleantake.example', token: 'application-token', fetcher: async () => Response.json({ plan: {}, provider: 'unknown', usage: {} }) }), /Invalid CleanTake planning receipt/);
});

test('remote film plans are validated before paid narration or rendering', () => {
  const context = { videoRequest: { duration: 60 }, files: [{ path: 'src/test.js', patch: '+const ready = true;' }] };
  const scene = { headline: 'Change', message: 'Ready', narration: Array(24).fill('word').join(' '), evidencePath: 'src/test.js', codeQuote: 'const ready = true;', removedLine: '', addedLine: '' };
  const plan = { title: 'Test', subtitle: 'Fixture', limitations: [], scenes: Array.from({ length: 5 }, () => ({ ...scene })) };
  assert.equal(validateFilm(context, plan), plan);
  assert.throws(() => validateFilm(context, { ...plan, scenes: [scene] }), /5-scene/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, evidencePath: 'unavailable.js' })) }), /PR patch/);
});

test('allowed repositories without video production do not post legacy greetings', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('GitHub should not be called'); });
  const body = JSON.stringify({ action: 'opened', number: 1, repository: { id: 1, full_name: 'remotely-works/cleantake' }, installation: { id: 1 }, pull_request: { number: 1 } });
  const env = { ALLOWED_REPOSITORIES: 'remotely-works/cleantake', VIDEO_REPOSITORIES: '', GITHUB_WEBHOOK_SECRET: 'test-secret', GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: 'unused' };
  const signature = createHmac('sha256', env.GITHUB_WEBHOOK_SECRET).update(body).digest('hex');
  const request = new Request('https://app.example/webhooks/github', { method: 'POST', headers: { 'x-github-event': 'pull_request', 'x-hub-signature-256': `sha256=${signature}` }, body });
  const response = await worker.fetch(request, env, {});
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'video production not enabled');
});
