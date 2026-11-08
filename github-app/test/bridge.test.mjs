import test from 'node:test';
import assert from 'node:assert/strict';
import { requestCodexJSON, requestFilmPlan } from '../src/codex-bridge.mjs';
import worker from '../src/worker.js';
import { validateFilm } from '../src/film-plan.mjs';

test('hosted Worker route requires authentication and preserves repository allowlist', async () => {
  const env = { RUNNER_TOKEN: 'test-token', CODEX_BRIDGE_URL: 'https://example.com', CODEX_BRIDGE_TOKEN: 'secret', ALLOWED_REPOSITORIES: 'remotely-works/cleantake' };
  const request = (context, token) => new Request('https://app.example/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(context) });
  assert.equal((await worker.fetch(request({}, null), env, {})).status, 401);
  assert.equal((await worker.fetch(request({ repository: 'other/repo' }, 'test-token'), env, {})).status, 403);
  assert.equal((await worker.fetch(request({ repository: 'remotely-works/cleantake', files: [] }, 'test-token'), env, {})).status, 400);
});

test('hosted planner client never needs a ChatGPT credential', async () => {
  const result = await requestFilmPlan({ repository: 'remotely-works/cleantake' }, {
    url: 'https://cleantake.example', token: 'application-token', fetcher: async (url, options) => {
      assert.equal(String(url), 'https://cleantake.example/api/plan');
      assert.equal(options.headers.Authorization, 'Bearer application-token');
      return Response.json({ plan: { scenes: [] }, authentication: 'codex-chatgpt', usage: { output_tokens: 1 } });
    },
  });
  assert.equal(result.authentication, 'codex-chatgpt');
});

test('remote film plans are validated before paid narration or rendering', () => {
  const context = { files: [{ path: 'src/test.js', patch: '+const ready = true;' }] };
  const scene = { headline: 'Change', message: 'Ready', narration: Array(24).fill('word').join(' '), evidencePath: 'src/test.js', codeQuote: 'const ready = true;' };
  const plan = { title: 'Test', subtitle: 'Fixture', limitations: [], scenes: Array.from({ length: 5 }, () => ({ ...scene })) };
  assert.equal(validateFilm(context, plan), plan);
  assert.throws(() => validateFilm(context, { ...plan, scenes: [scene] }), /five-scene/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, evidencePath: 'unavailable.js' })) }), /PR patch/);
});
