import test from 'node:test';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { filmSchema, validateFilm } from '../src/film-plan.mjs';

import { planFilm } from '../lib/film-plan.mjs';

test('the planner chooses patches across a large PR and controls how much of each to read', async () => {
  const files = Array.from({ length: 301 }, (_, i) => ({ path: `file-${i}`, patch: `+line ${i}` }));
  files[300].patch = '+' + 'x'.repeat(100000) + '\n+user-visible result';
  const context = { files, skipped: [], changedFiles: files.length, videoRequest: { duration: 30 } };
  const makeCall = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
  let turn = 0;
  let excerptBytes = 0;
  const fetcher = async (_url, { body }) => {
    const { messages } = JSON.parse(body);
    let calls;
    if (turn === 0) {
      assert.match(messages[0].content, /file-300/);
      assert.doesNotMatch(messages[0].content, /user-visible result/);
      calls = files.slice(0, 60).map((f, i) => makeCall(String(i), 'read_patch', { path: f.path }));
      calls.push(makeCall('long', 'read_patch', { path: 'file-300', start: 2 }));
    } else if (turn === 1) {
      assert.equal(messages.at(-1).content, '+user-visible result');
      calls = [makeCall('full', 'read_patch', { path: 'file-300' })];
    } else {
      excerptBytes = messages.at(-1).content.length;
      const scene = { html: '<b>What changed</b>', narration: Array(14).fill('word').join(' '),
        evidencePath: 'file-300', codeQuote: 'user-visible result', removedLine: '', addedLine: '' };
      calls = [makeCall('finish', 'finish_film', { title: 'Result', subtitle: 'A change', limitations: [], scenes: Array(3).fill(scene) })];
    }
    turn++;
    return Response.json({ model: 'test', choices: [{ message: { role: 'assistant', tool_calls: calls } }] });
  };
  const plan = await planFilm(context, { env: { OPENROUTER_API_KEY: 'test' }, fetcher });
  assert.equal(turn, 3);
  assert.ok(excerptBytes > 60000);
  assert.equal(plan.planning.inspectedFiles, 61);
  assert.equal(plan.planning.changedFiles, 301);
});

test('direct visuals retain patch evidence and reject active or external content', () => {
  const context = { videoRequest: { duration: 60 }, repository: 'remotely-works/cleantake', files: [{ path: 'src/test.js', patch: '--- a/src/test.js\n+++ b/src/test.js\n-const ready = false;\n+const ready = true;' }] };
  const scene = { html: '<style>@keyframes move{to{left:100px}}</style><div>Ready</div>', narration: Array(22).fill('word').join(' '), evidencePath: 'src/test.js', codeQuote: '', removedLine: 'const ready = false;', addedLine: 'const ready = true;' };
  const plan = { title: 'Test', subtitle: 'Fixture', limitations: [], scenes: Array.from({ length: 5 }, () => ({ ...scene })) };
  const item = filmSchema(context).properties.scenes.items;
  assert.equal(item.properties.evidencePath.type, 'string');
  assert.equal(JSON.stringify(item).includes(scene.addedLine), false);
  assert.equal(validateFilm(context, plan), plan);
  assert.ok(item.required.includes('html'));
  assert.equal(item.properties.illustration, undefined);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, removedLine: scene.addedLine })) }), /not removed/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, addedLine: scene.removedLine })) }), /not added/);
  for (const html of ['', '<script>doSomething()</script>', '<img src="https://example.org">', '<div onclick="test()">Ready</div>', '<style>@import "other.css";</style>']) {
    assert.throws(() => validateFilm(context, { ...plan, scenes: [{ ...scene, html }] }), /HTML/);
  }
});

test('remote film plans are validated before paid narration or rendering', () => {
  const context = { videoRequest: { duration: 60 }, files: [{ path: 'src/test.js', patch: '+const ready = true;' }] };
  const scene = { html: '<div>Ready</div>', narration: Array(24).fill('word').join(' '), evidencePath: 'src/test.js', codeQuote: 'const ready = true;', removedLine: '', addedLine: '' };
  const plan = { title: 'Test', subtitle: 'Fixture', limitations: [], scenes: Array.from({ length: 5 }, () => ({ ...scene })) };
  assert.equal(validateFilm(context, plan), plan);
  assert.equal(validateFilm(context, { ...plan, scenes: [scene] }).scenes.length, 1);
  assert.throws(() => validateFilm(context, { ...plan, scenes: [] }), /nonempty/);
  assert.throws(() => validateFilm(context, { ...plan, scenes: plan.scenes.map(s => ({ ...s, evidencePath: 'unavailable.js' })) }), /evidencePath/);
});

test('the renderer rejects direct GitHub deliveries without contacting GitHub', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('GitHub should not be called'); });
  const body = JSON.stringify({ action: 'opened', number: 1, repository: { id: 1, full_name: 'remotely-works/cleantake' }, installation: { id: 1 }, pull_request: { number: 1 } });
  const env = { CLOUD_SYNC_SECRET: 'fixture', CLOUD_APP_ID: '1' };
  const signature = createHmac('sha256', 'retired-secret').update(body).digest('hex');
  const request = new Request('https://app.example/webhooks/github', { method: 'POST', headers: { 'x-github-event': 'pull_request', 'x-hub-signature-256': `sha256=${signature}` }, body });
  const response = await worker.fetch(request, env, {});
  assert.equal(response.status, 404);
  const forged = new Request('https://app.example/internal/github', { method: 'POST', body, headers: { 'x-cleantake-signature': `sha256=${signature}` } });
  assert.equal((await worker.fetch(forged, env, {})).status, 401);
});
