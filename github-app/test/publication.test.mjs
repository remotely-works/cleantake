import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { publishJob, supersededFailure, videoComment } from '../src/github.mjs';
import { profile } from '../profile.mjs';

const job = {
  repository: 'remotely-works/cleantake', number: 25, repositoryId: 2, installationId: 3,
  headSha: 'a'.repeat(40), createdAt: Date.parse('2026-11-09T12:00:00Z'), status: 'ready',
  trigger: { id: 50, login: 'writer', url: 'https://github.com/remotely-works/cleantake/pull/25#issuecomment-50' },
  watchUrl: 'https://cleantake.example/watch/abc?token=fixture', result: { duration: 47.2, expiresAt: Date.parse('2026-11-16T12:00:00Z') },
};
const earlier = {
  id: 10, created_at: '2026-11-08T12:00:00Z', performed_via_github_app: { id: 1 },
  body: '<!-- cleantake:video -->\n### Video generation failed\nEarlier narration error.',
};
const latestUrl = 'https://github.com/remotely-works/cleantake/pull/25#issuecomment-60';

test('successful publication makes earlier failures visibly historical without losing their details', () => {
  const body = supersededFailure(earlier, job, 1, latestUrl);
  assert.ok(body.startsWith('### Earlier attempt — superseded by a successful video'));
  assert.ok(body.includes(`[Watch the latest video](${job.watchUrl})`));
  assert.ok(body.includes('<details>'));
  assert.ok(body.includes(earlier.body));
  assert.equal(supersededFailure({ ...earlier, body }, job, 1, latestUrl), body);
  const newer = { ...job, watchUrl: 'https://cleantake.example/watch/new', createdAt: job.createdAt + 1000 };
  const refreshed = supersededFailure({ ...earlier, body }, newer, 1, latestUrl);
  assert.ok(refreshed.includes(newer.watchUrl));
  assert.equal(refreshed.match(/<details>/g).length, 1);
  assert.equal(supersededFailure({ ...earlier, performed_via_github_app: { id: 99 } }, job, 1, latestUrl), null);
  assert.equal(supersededFailure({ ...earlier, created_at: '2026-11-10T12:00:00Z' }, job, 1, latestUrl), null);
  assert.equal(supersededFailure(earlier, { ...job, status: 'queued' }, 1, latestUrl), null);
  assert.equal(supersededFailure(earlier, { ...job, error: 'failed' }, 1, latestUrl), null);
  assert.equal(supersededFailure({ ...earlier, body: videoComment(job) }, job, 1, latestUrl), null);
});

test('PR comments identify the default voice and link to hosted video without attaching MP4 data', () => {
  assert.equal(profile.narrator, 'River');
  assert.equal(profile.voice, 'SAz9YHcvj6GT2YYXdXww');
  assert.match(videoComment({ ...job, status: 'queued' }), /generate River's narration/);
  assert.match(videoComment(job), /River narration/);
  assert.ok(videoComment(job).includes(`[Watch the 47-second video](${job.watchUrl})`));
  assert.doesNotMatch(videoComment(job), /data:video|!\[/);
});

test('publication scans later pages and never fails a ready video when historical annotation fails', async t => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const current = { id: 60, performed_via_github_app: { id: 1 }, body: '<!-- cleantake:video:request-50 -->\nPreparing' };
  const writes = [];
  const reads = [];
  const stranger = { ...earlier, id: 11, performed_via_github_app: { id: 99 } };
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname + new URL(url).search;
    reads.push(path);
    if (path === '/app/installations/3/access_tokens') return Response.json({ token: 'fixture-token' });
    if (path === '/repos/remotely-works/cleantake/pulls/25') return Response.json({ head: { sha: job.headSha }, state: 'open', node_id: 'fixture' });
    if (path.endsWith('/comments?per_page=100&page=1')) return Response.json([current, ...Array.from({ length: 99 }, (_, i) => ({ id: 100 + i, body: 'Human comment' }))]);
    if (path.endsWith('/comments?per_page=100&page=2')) return Response.json([earlier, stranger]);
    if (path === '/graphql') return Response.json({ data: { node: { reactionGroups: [{ content: 'THUMBS_UP', viewerHasReacted: true }] } } });
    if (options.method === 'PATCH') {
      writes.push({ path, body: JSON.parse(options.body).body });
      if (path.endsWith('/10')) return new Response('Unavailable', { status: 503 });
      if (path.endsWith('/60')) return Response.json({ ...current, html_url: latestUrl });
    }
    throw new Error(`Unexpected GitHub call: ${path}`);
  });
  const published = await publishJob(job, { GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey });
  assert.equal(published.html_url, latestUrl);
  assert.ok(reads.some(path => path.endsWith('page=2')));
  assert.deepEqual(writes.map(w => w.path.split('/').at(-1)), ['60', '10']);
  assert.match(writes[1].body, /superseded by a successful video/);
});

test('a failed PR reaction never stops a comment from being published', async t => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const warnings = t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname;
    if (path === '/app/installations/3/access_tokens') return Response.json({ token: 'fixture-token' });
    if (path === '/repos/remotely-works/cleantake/pulls/25') return Response.json({ head: { sha: job.headSha }, state: 'open', node_id: 'fixture' });
    if (path === '/graphql') return Response.json({ errors: [{ message: 'Something went wrong while executing your query' }] });
    if (path.endsWith('/issues/25/comments')) return options.method === 'GET' ? Response.json([]) : Response.json({ id: 61, html_url: latestUrl });
    throw new Error(`Unexpected GitHub call: ${path}`);
  });
  const published = await publishJob({ ...job, status: 'queued', result: undefined, watchUrl: undefined }, { GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey });
  assert.equal(published.html_url, latestUrl);
  assert.equal(warnings.mock.callCount(), 1);
  assert.match(warnings.mock.calls[0].arguments.join(' '), /could not update the PR reaction.*Something went wrong/);
});
