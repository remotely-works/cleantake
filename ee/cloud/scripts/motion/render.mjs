import { createRequire } from 'node:module';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { nanoframes } from '../../../../plugin/nanoframes.mjs';
import { illustrate } from './illustrate.mjs';

const fps = 24;
const frames = 72;

function nativeScene({ id, frames, fps }) {
  const card = (name, background) =>
    `<div style="position:absolute;inset:0;background:${background};display:grid;place-items:center">${name}</div>`;
  const board = `<div style="padding:36px;font: bold 32px Arial">Workspace<hr><p>First cut</p><p>Sound mix</p></div><div style="position:absolute;left:60%;top:32%;width:20%;height:16%;background:#c9fa72;color:#182439;border-radius:32px;text-align:center;font: bold 26px/64px Arial">Publish</div>`;
  const scenes = {
    'per-word-rise': 'Make every frame count',
    'focus-blur-resolve': 'Into sharp focus',
    'typed-prompt': 'Show the new timeline',
    'count-up': '1280',
    'agent-cursor': board,
    'ui-focus-zoom': board,
    'push-in': card('Closer', 'radial-gradient(circle,#546ac3,#182439)'),
    'before-after-wipe': card('Draft', '#5365ae') + card('Final', '#177054'),
  };
  if (!Object.hasOwn(scenes, id)) throw Error(`Missing native scene: ${id}`);
  document.body.style.cssText =
    'margin:0;overflow:hidden;background:#182439;color:#fff;display:grid;place-items:center;height:100vh;font:bold 56px Arial';
  const el = document.createElement('div');
  el.dataset.nf = id;
  el.dataset.point = '0.7 0.4';
  el.innerHTML = scenes[id];
  if (el.children.length) el.style.cssText = 'position:relative;width:100vw;height:100vh';
  document.body.replaceChildren(el);
  window.seek = window.mountComponents(document.body, { fps, frames });
}

export async function renderPreviews(entries, folder) {
  const { chromium } = createRequire(join(nanoframes, 'browser/package.json'))('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 768, height: 432 } });
    await page.route('https://motion.test/**', (route) => {
      const name = new URL(route.request().url()).pathname;
      if (name === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
      if (!['/components.js', '/motion.js'].includes(name)) return route.abort();
      return route.fulfill({ path: join(nanoframes, 'kits', name) });
    });
    await page.goto('https://motion.test/');
    await page.evaluate(async () => {
      window.mountComponents = (await import('/components.js')).mountComponents;
    });
    for (const { id, usage } of entries) {
      const images = [];
      if (usage) await page.evaluate(nativeScene, { id, frames, fps });
      else await page.evaluate(illustrate, id);
      for (let frame = 0; frame < frames; frame++) {
        if (usage) {
          await page.evaluate((frame) => window.seek(frame), frame);
          images.push(await page.screenshot({ type: 'jpeg', quality: 94 }));
        } else {
          const image = await page.evaluate((time) => window.draw(time), frame / (frames - 1));
          images.push(Buffer.from(image.split(',')[1], 'base64'));
        }
      }
      execFileSync(
        'ffmpeg',
        [
          '-loglevel',
          'error',
          '-f',
          'image2pipe',
          '-framerate',
          String(fps),
          '-i',
          'pipe:0',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '18',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          join(folder, `${id}.mp4`),
        ],
        { input: Buffer.concat(images) },
      );
    }
  } finally {
    await browser.close();
  }
}
