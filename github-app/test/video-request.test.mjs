import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { generateKeyPairSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeRequest, parseVideoRequest, requestProfile } from '../src/video-request.mjs';
import { filmRequest, validateFilm } from '../src/film-plan.mjs';
import { enqueueVideo, videoAPI } from '../src/video-api.mjs';
import { captionCues } from '../lib/narration.mjs';
import { compose, coverHTML } from '../lib/composition.mjs';
import { triggerMention } from '../src/mentions.mjs';

const context = { repository: 'remotely-works/cleantake', number: 1, title: 'Retry policy', files: [{ path: 'retry.mjs', patch: '-const attempts = 2;\n+const attempts = 3;' }] };
const scene = { html: '<style>@keyframes slide{to{transform:translateX(42px)}}</style><div style="animation:slide 1s both">Third attempt</div>', narration: 'The retry policy now allows three attempts before it reports a failed request to callers.', evidencePath: 'retry.mjs', codeQuote: '', removedLine: 'const attempts = 2;', addedLine: 'const attempts = 3;' };
const plan = { title: 'Retry policy', subtitle: 'Bounded retries', limitations: ['Patch evidence only.'], scenes: Array.from({ length: 3 }, () => ({ ...scene })) };

test('the planner chooses duration unless a viewer requests a target', () => {
  assert.equal(normalizeRequest().duration, null);
  const request = parseVideoRequest('@cleantake\nDuration: 30s\nTheme: dark\nTitle: Retry policy\nFocus: Explain retry limits.');
  assert.equal(request.theme, 'dark');
  assert.equal(request.title, 'Retry policy');
  assert.equal(request.focus, 'Explain retry limits.');
  assert.equal(parseVideoRequest('@cleantake make it 60 seconds with a dark theme').duration, 60);
  assert.equal(parseVideoRequest('@cleantake\n> Theme: dark\n```\nTheme: dark\n```').theme, null);
  assert.equal(parseVideoRequest('@cleantake\nDuration: 45s').duration, 45);
  assert.equal(parseVideoRequest('@cleantake\nDuration: 1.5 minutes').duration, 90);
  assert.equal(parseVideoRequest('@cleantake\nFocus: explain the old 30 seconds timeout').duration, null);
  assert.throws(() => parseVideoRequest('@cleantake\nDuration: 0s'), /positive/);
  assert.throws(() => normalizeRequest({ voice: 'custom' }), /Unsupported/);
  assert.throws(() => normalizeRequest({ instructions: 'x'.repeat(1601) }), /maximum/);
});

test('preserve the title while allowing the planner to choose one or many scenes', () => {
  const supplied = { ...context, videoRequest: { title: 'Retry policy', focus: 'Explain retry limits.', theme: 'dark' } };
  const request = filmRequest(supplied);
  assert.match(request.prompt, /Choose the runtime/);
  assert.match(filmRequest({ ...context, description: "A previously manual step" }).prompt, /A previously manual step/);
  assert.match(request.prompt, /Explain retry limits/);
  assert.equal(request.schema.properties.scenes.minItems, 1);
  assert.deepEqual(request.schema.properties.title.enum, ['Retry policy']);
  assert.equal(validateFilm(supplied, plan), plan);
  assert.throws(() => validateFilm(supplied, { ...plan, title: 'Ignored preference' }), /requested title/);
  for (const scenes of [[scene], Array(9).fill(scene)]) assert.equal(validateFilm(supplied, { ...plan, scenes }).scenes.length, scenes.length);
  assert.equal(request.schema.properties.scenes.maxItems, undefined);
});

test('queue identity includes instructions and base revision; receipt requires a positive measured duration', async () => {
  const captured = [];
  const env = { VIDEO_REPOSITORIES: context.repository, VIDEO_JOBS: {
    idFromName: value => value,
    get: () => ({ fetch: async request => {
      if (request.method === 'GET') return Response.json({ ...captured[0], id: 'a'.repeat(64), status: 'running', renderSecretHash: createHash('sha256').update('fixture').digest('hex') });
      const value = await request.json(); captured.push(value); return Response.json(value);
    } }),
  } };
  const input = { repository: context.repository, number: 1, repositoryId: 2, installationId: 3, headSha: 'b'.repeat(40), baseSha: 'c'.repeat(40) };
  await enqueueVideo(input, env);
  await enqueueVideo({ ...input, request: { theme: 'dark', focus: 'Retry limits' } }, env);
  await enqueueVideo({ ...input, baseSha: 'd'.repeat(40) }, env);
  assert.equal(captured[0].profile.duration, null);
  assert.equal(captured[1].request.focus, 'Retry limits');
  assert.equal(new Set(captured.map(j => j.id)).size, 3);
  const response = await videoAPI(new Request(`https://app.example/api/jobs/${'a'.repeat(64)}/complete`, { method: 'POST', headers: { Authorization: 'Bearer fixture' }, body: JSON.stringify({ result: { duration: 0, width: 1920, height: 1080, expiresAt: Date.now() + 10000 } }) }), env, {});
  assert.equal(response.status, 400);
  const forged = await videoAPI(new Request(`https://app.example/api/jobs/${'a'.repeat(64)}/complete`, { method: 'POST', headers: { Authorization: 'Bearer another-job' }, body: '{}' }), env);
  assert.equal(forged.status, 401);
});

test('unequal narration lengths produce independent shots, immediate speech and a matching cover', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'cleantake-request-'));
  try {
    const selected = requestProfile({ theme: 'dark' });
    const quoted = { ...plan, scenes: plan.scenes.map(s => ({ ...s, addedLine: 'const color = "#fff";' })) };
    const duration = await compose(folder, { ...context, files: [{ path: 'plugin/retry.mjs' }] }, quoted, [2, 1.2, 8, 3.75].map((duration, i) => ({ src: `audio/${i}.wav`, duration })), selected);
    const shotPlan = JSON.parse(await readFile(join(folder, 'edit/shot-plan.json'), 'utf8'));
    const last = await readFile(join(folder, 'scenes/s3.html'), 'utf8');
    const totalFrames = shotPlan.scenes.reduce((sum, s) => sum + s.duration, 0);
    assert.equal(totalFrames / shotPlan.fps, duration);
    assert.deepEqual(shotPlan.scenes.slice(1, -1).map(s => s.duration), [42, 246, 119]);
    assert.ok(shotPlan.audio[0].at / shotPlan.fps < 0.2);
    assert.equal(shotPlan.scenes[0].duration, 66);
    assert.equal(await readFile(join(folder, shotPlan.scenes[0].src), 'utf8'), coverHTML(context, quoted, selected));
    assert.equal(shotPlan.scenes.at(-1).id, 'end');
    assert.equal(shotPlan.scenes.at(-1).duration, 90);
    assert.match(last, /background: var\(--ground, #0d1117\)/);
    assert.ok(last.includes('@keyframes slide'));
    assert.ok(last.includes('Third attempt'));
    assert.ok(!last.includes('const color'));
    assert.match(await readFile(join(folder, 'film.html'), 'utf8'), /sandbox="allow-same-origin"/);
    assert.match(coverHTML(context, plan, selected), /background: var\(--ground, #0d1117\)/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('captions follow the original speech timestamps and preserve the closing words', () => {
  const text = 'Open the repo. Use the site’s own brand.';
  const starts = Array.from(text, (_, i) => i / 10);
  const cues = captionCues({ characters: [...text], character_start_times_seconds: starts });
  assert.deepEqual(cues, [{ start: 0, text: 'Open the repo.' }, { start: 1.5, text: 'Use the site’s own brand.' }]);
  assert.deepEqual(captionCues(null), []);
  const excerpt = { ...scene, codeQuote: 'attempts = 3' };
  assert.equal(validateFilm(context, { ...plan, scenes: [excerpt] }).scenes[0].codeQuote, excerpt.codeQuote);
  assert.throws(() => validateFilm(context, { ...plan, scenes: [{ ...excerpt, codeQuote: 'attempts = 4' }] }), /does not match/);
});

test('authorized mention passes requested changes through to the queued job', async t => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const queued = [];
  const env = { GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey, VIDEO_REPOSITORIES: context.repository,
    VIDEO_JOBS: { idFromName: x => x, get: () => ({ fetch: async request => { const job = await request.json(); queued.push(job); return Response.json(job); } }) } };
  t.mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url).pathname;
    if (path === '/app/installations/3/access_tokens') return Response.json({ token: 'fixture' });
    if (path.endsWith('/collaborators/writer/permission')) return Response.json({ permission: 'write' });
    if (path.endsWith('/pulls/1')) return Response.json({ state: 'open', title: 'Retry policy', base: { repo: { private: true, id: 2 }, sha: 'a'.repeat(40) }, head: { repo: { full_name: context.repository }, sha: 'b'.repeat(40) } });
    throw new Error(`Unexpected path: ${path}`);
  });
  const response = await triggerMention({ issue: { number: 1, pull_request: {} }, repository: { full_name: context.repository, id: 2 }, installation: { id: 3 }, sender: { id: 4 },
    comment: { id: 5, user: { id: 4, login: 'writer', type: 'User' }, body: '@cleantake\nDuration: 30s\nTheme: dark\nTitle: Retry policy\nFocus: Explain retry limits.' } }, env, {});
  assert.equal(response.status, 200);
  assert.equal(queued[0].request.title, 'Retry policy');
  assert.equal(queued[0].request.focus, 'Explain retry limits.');
  assert.equal(queued[0].profile.duration, 30);
  assert.equal(queued[0].profile.theme, 'dark');
});
