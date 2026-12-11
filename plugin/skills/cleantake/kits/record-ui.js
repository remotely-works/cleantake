/** Record only the chosen interaction on an already prepared Playwright page into a WebM file. The caller owns the browser, viewport, starting state and observation time. */
export async function recordUI(page, path, demonstrate) {
  const size = page.viewportSize();
  if (!size) throw new Error('Set a fixed viewport before recording the UI');
  await page.screencast.start({ path, size });
  try {
    await demonstrate(page);
  } finally {
    await page.screencast.stop();
  }
}
