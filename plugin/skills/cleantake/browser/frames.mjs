import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const usage = 'node browser/frames.mjs PAGE WIDTHxHEIGHT[@SCALE] FRAME|START:END';

function selection(size, range) {
  const dimensions = /^(\d+)x(\d+)(?:@([1-4]))?$/.exec(size);
  const frames = /^(\d+)(?::(\d+))?$/.exec(range);
  if (!dimensions || !frames) throw new Error(usage);
  const width = Number(dimensions[1]);
  const height = Number(dimensions[2]);
  const start = Number(frames[1]);
  const end = frames[2] === undefined ? start + 1 : Number(frames[2]);
  if (![width, height, start, end].every(Number.isSafeInteger) || width < 1 || height < 1 || end <= start) {
    throw new Error('Use positive viewport dimensions and a nonempty frame range with an exclusive end.');
  }
  return { viewport: { width, height }, scale: Number(dimensions[3] ?? 1), start, end };
}

async function* capture(input, { viewport, scale, start, end }) {
  const { chromium } = await import('playwright-core');
  const chrome = process.env.CHROME_PATH;
  const browser = await chromium.launch({ ...(chrome ? { executablePath: chrome } : { channel: 'chrome' }), args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: scale, mobile: false });
    let scriptError;
    page.on('pageerror', error => { scriptError ??= error; });
    page.on('requestfailed', request => {
      if (request.url().startsWith('file:')) scriptError ??= new Error(`${request.failure()?.errorText ?? 'Failed'} loading ${request.url()}`);
    });
    const url = /^https?:\/\//i.test(input) ? input : pathToFileURL(resolve(input)).href;
    const response = await page.goto(url, { timeout: 0 });
    if (response && !response.ok()) throw new Error(`${response.status()} loading ${url}`);
    for (let frame = start; frame < end; frame++) {
      try {
        await page.evaluate(async index => {
          document.documentElement.style.setProperty('--frame', String(index));
          await window.draw?.(index);
          document.documentElement.getBoundingClientRect();
          await document.fonts.ready;
          const images = Array.from(document.images).filter(image => image.currentSrc || image.src);
          await Promise.all(images.map(image => image.decode()));
        }, frame);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
        if (scriptError) throw scriptError;
        yield Buffer.from(data, 'base64');
      } catch (error) {
        throw new Error(`${input}, frame ${frame}: ${error.message}`);
      }
    }
  } finally {
    await browser.close();
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else {
    if (args.length !== 3) throw new Error(usage);
    const [page, size, range] = args;
    await pipeline(capture(page, selection(size, range)), process.stdout);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
