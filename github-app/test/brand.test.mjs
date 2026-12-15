import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import worker from '../src/worker.js';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brandForTheme, brandProfile, cloudBrand, normalizeBrand } from '../src/brand.mjs';
import { filmRequest, filmSchema, validateFilm } from '../src/film-plan.mjs';
import { requestProfile } from '../src/video-request.mjs';

import { VideoJobs } from '../src/jobs.mjs';
import { Renderer } from '../src/renderer.mjs';
import { callToAction, compose, coverHTML } from '../lib/composition.mjs';
import { brandRule } from '../lib/video.mjs';
import { filmVersion, profile } from '../profile.mjs';

const reply = {
  repo: 'remotely-works/cleantake',
  brand: { name: 'cleantake', theme: 'light', tokens: {
    accent: '#E4F222', titleUnderline: '#E4F222', ink: '#0C0A08', muted: '#6B6A64', ground: '#F5F4F1', surface2: '#FAFAF8', border: '#DDDCD5',
    displayFont: 'Roobert', bodyFont: 'Inter', monoFont: 'IBM Plex Mono', footerLine: 'A Remotely product',
    positioning: 'Don’t just announce your new feature. Show it in a video.', audience: 'Product managers and product engineers responsible for launches.',
    promise: 'Turn what your team built into a polished launch video.',
  } },
  voice: { default: 'sarah', id: 'EXAVITQu4vr4xnSDxMaL', tone: 'Plain words, short sentences.', rules: 'Name no competitors\nNo superlatives or fake urgency' },
  cta: { line: 'Update CleanTake in Claude Code, then restart it.', target: 'claude plugin marketplace update cleantake\nclaude plugin update cleantake@cleantake' },
};
const context = { repository: 'remotely-works/cleantake', number: 75, title: 'Use the Cloud brand', url: 'https://github.com/remotely-works/cleantake/pull/75', files: [{ path: 'plugin/retry.mjs', patch: '-const attempts = 2;\n+const attempts = 3;' }] };
const scene = { html: '<div>Stop after three attempts.</div>', narration: 'The retry policy now allows three attempts.', evidencePath: 'plugin/retry.mjs', removedLine: 'const attempts = 2;', addedLine: 'const attempts = 3;' };
const plan = { title: 'Retries stop after three attempts', titleMark: 'three attempts', subtitle: 'Bounded retries', limitations: [], scenes: [scene] };
const clips = [{ src: 'audio/a/hook.wav', duration: 1.5 }, { src: 'audio/a/line-1.wav', duration: 2 }];

async function composed(brand, selected = requestProfile({})) {
  const folder = await mkdtemp(join(tmpdir(), 'cleantake-brand-'));
  try {
    await compose(folder, context, plan, clips, selected, brand);
    const read = name => readFile(join(folder, 'scenes', name), 'utf8');
    return { cover: await read('cover.html'), scene: await read('s1.html'), end: await read('end.html') };
  } finally { await rm(folder, { recursive: true, force: true }); }
}

function hosted(t, cloud) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const jobsStorage = { sql: { exec: (query, ...values) => { const rows = db.prepare(query).all(...values); return { toArray: () => rows }; } }, setAlarm: async () => {} };
  const rendererStorage = new Map(), containers = [], comments = [], cloudCalls = [];
  const env = {
    GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'pem', type: 'pkcs8' }),
    VIDEO_REPOSITORIES: context.repository, PUBLIC_ORIGIN: 'https://app.example', OPENROUTER_API_KEY: 'openrouter-key', ELEVENLABS_API_KEY: 'voice-key',
    CLOUD_JOB_URL: 'https://cloud.example/v1/renders/github', CLOUD_SYNC_SECRET: 'shared-secret',
  };
  const jobs = new VideoJobs({ storage: jobsStorage, blockConcurrencyWhile: fn => fn() }, env);
  const renderer = new Renderer({
    storage: {
      get: async key => rendererStorage.get(key),
      put: async (key, value) => { if (typeof key === 'object') for (const [k, v] of Object.entries(key)) rendererStorage.set(k, v); else rendererStorage.set(key, value); },
      setAlarm: async () => {},
    },
    waitUntil: () => {},
    container: { running: false, start: options => containers.push(JSON.parse(options.env.JOB)), setInactivityTimeout: async () => {}, monitor: () => new Promise(() => {}) },
  }, env);
  env.VIDEO_JOBS = { idFromName: name => name, get: () => jobs };
  env.RENDERER = { idFromName: name => name, get: () => ({ fetch: (url, init) => renderer.fetch(new Request(url, init)) }) };
  t.mock.method(console, 'log', () => {});
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const target = new URL(url);
    if (target.origin === 'https://cloud.example') { cloudCalls.push({ target, options }); return cloud(); }
    if (target.pathname === '/app/installations/3/access_tokens') return Response.json({ token: 'installation-token' }, { status: 201 });
    if (target.pathname === `/repos/${context.repository}/pulls/75`) return Response.json({ head: { sha: 'b'.repeat(40) }, state: 'open', node_id: 'fixture' });
    if (target.pathname === '/graphql') return Response.json({ data: { node: { reactionGroups: [{ content: 'EYES', viewerHasReacted: true }] } } });
    if (target.pathname === `/repos/${context.repository}/issues/75/comments`) {
      if (options.method === 'GET') return Response.json([]);
      comments.push(JSON.parse(options.body).body);
      return Response.json({ id: 60, html_url: `${context.url}#issuecomment-60` });
    }
    throw new Error(`Unexpected call: ${url}`);
  });
  const start = async () => {
    const repository = { full_name: context.repository, id: 2, private: true };
    const body = JSON.stringify({ action: 'opened', repository, installation: { id: 3 }, number: 75,
      pull_request: { number: 75, head: { sha: 'b'.repeat(40), repo: repository }, base: { sha: 'c'.repeat(40) }, title: context.title } });
    const signature = createHmac('sha256', 'fixture').update(body).digest('hex');
    const pending = [];
    const send = () => worker.fetch(new Request('https://app.example/webhooks/github', { method: 'POST', body,
      headers: { 'x-github-event': 'pull_request', 'x-hub-signature-256': `sha256=${signature}` } }),
      { ...env, ALLOWED_REPOSITORIES: context.repository, GITHUB_WEBHOOK_SECRET: 'fixture' }, { waitUntil: task => pending.push(task) });
    const { jobId } = await (await send()).json();
    await Promise.all(pending);
    assert.equal((await (await send()).json()).jobId, jobId);
    await Promise.all(pending);
    assert.equal(containers.length, 1);
    return { job: jobs.get(jobId), container: containers[0], comment: comments[0], cloudCalls };
  };
  return { start };
}

test('a PR video takes its look, voice, guidance and call to action from the repository brand', async t => {
  const { job, container, comment, cloudCalls } = await hosted(t, () => Response.json(reply)).start();
  const brand = normalizeBrand(reply);
  assert.equal(cloudCalls.length, 1);
  assert.equal(cloudCalls[0].target.href, 'https://cloud.example/v1/renders/github/brand?repo=remotely-works%2Fcleantake');
  assert.equal(cloudCalls[0].options.headers.Authorization, 'Bearer shared-secret');
  assert.equal(cloudCalls[0].options.redirect, 'manual');
  assert.equal(job.status, 'running');
  assert.deepEqual(job.brand, brand);
  assert.deepEqual([job.profile.narrator, job.profile.voice], ['Sarah', 'EXAVITQu4vr4xnSDxMaL']);
  assert.match(comment, /generate Sarah's narration/);
  assert.match(comment, /narrator: Sarah/);
  assert.deepEqual(container.brand, brand);
  assert.equal(container.profile.voice, 'EXAVITQu4vr4xnSDxMaL');

  assert.deepEqual(brand.colors, { accent: '#E4F222', ink: '#0C0A08', muted: '#6B6A64', ground: '#F5F4F1', surface2: '#FAFAF8', border: '#DDDCD5', titleUnderline: '#E4F222' });
  assert.equal(brand.promise, undefined);
  const rule = brandRule(brand);
  for (const declaration of ['--display: "Roobert", sans-serif;', '--text: "Inter", sans-serif;', '--mono: "IBM Plex Mono", "Geist Mono", monospace;',
    '--accent: #E4F222;', '--ground: #F5F4F1;', '--ink: #0C0A08;', '--muted: #6B6A64;', '--surface2: #FAFAF8;', '--border: #DDDCD5;', '--title-underline: #E4F222;']) {
    assert.ok(rule.includes(declaration), declaration);
  }
  const film = await composed(brand, brandProfile(requestProfile({}), brand));
  assert.match(film.scene, /background: var\(--ground, #fff\)/);
  assert.match(film.scene, /color: var\(--ink, #1f2328\)/);
  assert.ok(film.cover.includes('<h1>Retries stop after <span class="mark">three attempts</span></h1>'));
  assert.ok(film.end.includes('<h1 id="end-title">Update CleanTake in Claude Code, then restart it.</h1>'));
  assert.ok(film.end.includes('<code>claude plugin marketplace update cleantake</code><code>claude plugin update cleantake@cleantake</code>'));
  assert.ok(film.end.includes('<p id="end-signoff" class="signoff">A Remotely product</p>'));
  assert.doesNotMatch(film.end, /end-line/);

  const planned = { ...context, brand };
  const { prompt, schema } = filmRequest(planned);
  assert.match(prompt, /Sarah narrates in English/);
  assert.match(prompt, /brand guidance follows[^\n]*Do not recite it[^\n]*only from the repository evidence/);
  assert.ok(prompt.includes(JSON.stringify({ colors: brand.colors, positioning: brand.positioning, audience: brand.audience, writingVoice: 'Plain words, short sentences.', copyRules: 'Name no competitors\nNo superlatives or fake urgency' })));
  assert.doesNotMatch(prompt, /polished launch video/);
  assert.ok(schema.required.includes('titleMark'));
  assert.equal(validateFilm(planned, plan), plan);
  assert.throws(() => validateFilm(planned, { ...plan, titleMark: 'four attempts' }), /titleMark/);
});

test('a brand drawn for another theme keeps its accent, fonts and voice but not its surfaces or underline', async () => {
  const brand = brandForTheme(normalizeBrand(reply), 'dark');
  assert.deepEqual(brand.colors, { accent: '#E4F222' });
  assert.equal(brandForTheme(normalizeBrand(reply), 'light').colors.ground, '#F5F4F1');
  assert.equal(filmSchema({ ...context, brand }).properties.titleMark, undefined);
  const film = await composed(brand, brandProfile(requestProfile({ theme: 'dark' }), brand));
  assert.ok(film.cover.includes('<h1>Retries stop after three attempts</h1>'));
  assert.match(film.cover, /background: var\(--ground, #0d1117\)/);
  assert.doesNotMatch(brandRule(brand), /--ground|--title-underline/);
  assert.ok(brandRule(brand).includes('--accent-tint: color-mix(in srgb, #E4F222 24%, transparent);'));
});

test('values a film could not render safely are dropped from the brand', () => {
  const brand = normalizeBrand({ brand: { theme: 'sepia', tokens: { accent: 'red; } body { display: none', ink: '#12', displayFont: 'Evil"; } * { color: red', bodyFont: "'Söhne', Inter, sans-serif", monoFont: 'Geist Mono, monospace', footerLine: 'x'.repeat(200) } },
    voice: { default: 'sarah', id: '../../v1/voices' }, cta: { line: 7, target: 'one\n\n two \nthree\nfour\nfive' } });
  assert.equal(brand.theme, 'light');
  assert.deepEqual(brand.colors, {});
  assert.deepEqual(brand.fonts, { display: '', text: '', mono: 'Geist Mono' });
  assert.equal(brand.footerLine.length, 80);
  assert.deepEqual(brand.voice, { narrator: '', id: '', tone: '', rules: '' });
  assert.deepEqual(brand.cta, { line: '', commands: ['one', 'two', 'three', 'four'] });
  assert.equal(brandProfile(profile, brand), profile);
  assert.equal(callToAction(context, brand).kind, 'update');
});

test('a repository without a Cloud brand gets the fixed profile and the built-in film', async t => {
  const { job, container, comment } = await hosted(t, () => Response.json({ repo: null, brand: null })).start();
  assert.equal(job.status, 'running');
  assert.equal(job.brand, null);
  assert.deepEqual([job.profile.narrator, job.profile.voice], [profile.narrator, profile.voice]);
  assert.match(comment, /generate River's narration/);
  assert.equal(container.brand, null);
  assert.equal(container.profile.voice, profile.voice);

  assert.equal(brandRule(null), ':root { --display: "Roobert", sans-serif; --text: "Inter", sans-serif; --mono: "Geist Mono", monospace; }');
  const film = await composed(null);
  assert.ok(film.cover.includes('<h1>Retries stop after three attempts</h1>'));
  assert.equal(film.cover, coverHTML(context, plan, requestProfile({})));
  assert.ok(film.end.includes('<h1 id="end-title">Update CleanTake</h1>'));
  assert.ok(film.end.includes('<p id="end-line" class="line">Get this change in Claude Code, then restart it.</p>'));
  assert.doesNotMatch(film.end, /end-signoff/);
  assert.equal(callToAction({ ...context, repository: 'example/app' }), null);
  assert.equal(callToAction({ ...context, files: [{ path: 'ee/cloud/page.tsx' }] }, normalizeBrand(reply)), null);
  const { prompt, schema } = filmRequest(context);
  assert.match(prompt, /River narrates in English/);
  assert.doesNotMatch(prompt, /brand guidance|titleMark/);
  assert.ok(!schema.required.includes('titleMark'));
  assert.equal(validateFilm(context, { ...plan, titleMark: undefined }).title, plan.title);
  assert.equal(filmVersion, 'video-requests-v18');
});

test('an unreachable or failing Cloud never stops a PR video: the job renders with the fixed profile', async t => {
  const errors = t.mock.method(console, 'error', () => {});
  for (const cloud of [() => { throw new Error('connect ECONNREFUSED'); }, () => new Response('Unavailable', { status: 503 }), () => new Response('<html>', { status: 200 }), () => new Response(null, { status: 302, headers: { Location: 'https://elsewhere.example' } })]) {
    await t.test('fallback', async t => {
      const { job, container, comment, cloudCalls } = await hosted(t, cloud).start();
      assert.equal(cloudCalls.length, 1);
      assert.equal(job.status, 'running');
      assert.equal(job.brand, null);
      assert.equal(job.profile.voice, profile.voice);
      assert.match(comment, /narrator: River/);
      assert.equal(container.brand, null);
    });
  }
  assert.equal(errors.mock.callCount(), 4);
  assert.ok(errors.mock.calls.every(call => /fixed profile applies/.test(call.arguments[0])));
  assert.equal(await cloudBrand({ CLOUD_SYNC_SECRET: 'shared-secret' }, context.repository), null);
});
