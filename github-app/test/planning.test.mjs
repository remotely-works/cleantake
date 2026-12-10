import test from 'node:test';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { filmSchema, validateFilm } from '../src/film-plan.mjs';
import { sceneShot, callToAction } from '../lib/composition.mjs';
import { boundContext } from '../src/pr-evidence.mjs';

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

test('a PR with more than 60 small changes retains a file named in the brief', () => {
  const files = Array.from({ length: 101 }, (_, index) => ({ path: `src/file-${index}.js`, patch: '+run();' }));
  const focus = 'Show the change in src/file-100.js.';
  const context = boundContext({ files, skipped: [], videoRequest: { focus } });
  assert.equal(context.files.length, 60);
  assert.equal(context.skipped.length, 41);
  assert.equal(context.files[0].path, 'src/file-100.js');
});

test('plans retain removed and added evidence for PR shots and the update end card', () => {
  const context = { videoRequest: { duration: 60 }, repository: 'remotely-works/cleantake', files: [{ path: 'src/test.js', patch: '--- a/src/test.js\n+++ b/src/test.js\n-const ready = false;\n+const ready = true;' }] };
  const scene = { headline: 'Change', message: 'Ready', narration: Array(22).fill('word').join(' '), evidencePath: 'src/test.js', codeQuote: '', removedLine: 'const ready = false;', addedLine: 'const ready = true;' };
  const plan = { title: 'Test', subtitle: 'Fixture', limitations: [], scenes: Array.from({ length: 5 }, () => ({ ...scene })) };
  const item = filmSchema(context).properties.scenes.items;
  assert.deepEqual(item.properties.evidencePath.enum, ['src/test.js']);
  assert.equal(JSON.stringify(item).includes(scene.addedLine), false);
  assert.equal(validateFilm(context, plan), plan);
  assert.equal(sceneShot(scene), 'diff');
  assert.equal(callToAction(context).kind, 'update');
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, removedLine: scene.addedLine })) }), /not removed/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, addedLine: scene.removedLine })) }), /not added/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(({ removedLine, ...s }) => s) }), /5-scene/);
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
