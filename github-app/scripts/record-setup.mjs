import { createRequire } from 'node:module';
import { recordUI } from '../../plugin/skills/cleantake/kits/record-ui.js';
import { setupDemo } from '../src/product-demo.mjs';

const require = createRequire(new URL('../../plugin/skills/cleantake/browser/package.json', import.meta.url));
const { chromium } = require('playwright-core');
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
try {
  const context = await browser.newContext({viewport:{width:1280,height:720}, serviceWorkers:'block', acceptDownloads:false});
  await context.route('**/*', route => {
    const request = route.request();
    return new URL(request.url()).origin === new URL(setupDemo).origin && request.method() === 'GET' ? route.continue() : route.abort();
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(setupDemo, {waitUntil:'domcontentloaded'});
  const card = page.locator('#start .card');
  await card.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const prompt = page.locator('#setup-prompt');
  const before = await prompt.inputValue();
  await recordUI(page, process.argv[2], async () => {
    await page.waitForTimeout(900);
    await card.locator('label').filter({hasText:'Codex'}).click();
    await page.waitForFunction(old => document.querySelector('#setup-prompt')?.value !== old, before);
    await page.waitForTimeout(1500);
  });
} finally { await browser.close(); }
