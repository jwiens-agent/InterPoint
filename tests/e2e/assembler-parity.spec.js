// Phase 2 gate: the assembled deck must look the same as the Phase 1 (library convert()) output.
// Each slide is frozen at step 0 / t=0 with the bridge's seek command, at a fixed viewport.
//
// Slides that embed a GIF are SKIPPED (they animate on their own and cannot be frozen from
// outside the sandboxed iframe). They are listed in the test output for manual review.
import { test, expect } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { allDecks, externalDecks, skipReason } from '../support/testData.js';
import { settledShot, visibleGifSlides } from '../support/viewer.js';

const decks = allDecks();
const gifSlides = new Map(decks.map((d) => [d.path, visibleGifSlides(d.path)])); // at collection time, not while a browser holds the deck
const TOLERANCE = 0.002; // fraction of differing pixels per slide
test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

// Each pass gets its own browser context and closes it afterwards: with the 82 MB IES deck, keeping the first
// pass's page alive while the second one converts the same deck again ran Firefox out of memory ("Target crashed").
async function capture(browser, baseURL, url, file, skip) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  try {
    return await captureOn(await context.newPage(), url, file, skip);
  } finally {
    await context.close();
  }
}

async function captureOn(page, url, file, skip) {
  await page.goto(url);
  await page.setInputFiles('#file', file);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  // the bridge reports state once the iframe has loaded; a seek sent earlier would be lost
  await expect.poll(() => page.evaluate(() => !!window.interpoint.viewer.state)).toBe(true);
  // the player's own slide count (hidden slides excluded), not the pre-bridge placeholder
  const n = await page.evaluate(() => window.interpoint.viewer.state.total);
  await page.addStyleTag({ content: 'header,details,#sidebar{display:none!important}' }); // stage only
  const shots = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (skip.has(i)) continue;
    await page.evaluate((index) => window.interpoint.viewer.cmd('seek', { index }), i);
    await expect.poll(() => page.evaluate(() => window.interpoint.viewer.state?.index)).toBe(i);
    shots[i] = await settledShot(page, page.locator('#viewer'));
  }
  return shots;
}

for (const deck of decks) {
  const f = deck.name;
  test(`assembled output matches Phase 1 output: ${f}${deck.external ? ' (external)' : ''}`, async ({ browser, baseURL }) => {
    test.setTimeout(300000); // two full passes with a screenshot per slide (animation.pptx: 54 slides)
    const file = deck.path;
    const skip = new Set(gifSlides.get(file));
    if (skip.size) console.log(`${f}: GIF slides skipped, review manually: ${[...skip].map((k) => k + 1).join(', ')}`);
    const ref = await capture(browser, baseURL, '/?legacy', file, skip);
    const got = await capture(browser, baseURL, '/', file, skip);
    expect(got.length).toBe(ref.length);
    const bad = [];
    for (let i = 0; i < ref.length; i++) {
      if (skip.has(i)) continue;
      const a = PNG.sync.read(ref[i]);
      const b = PNG.sync.read(got[i]);
      expect([b.width, b.height]).toEqual([a.width, a.height]);
      const ratio = pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.1 }) / (a.width * a.height);
      if (ratio > TOLERANCE) bad.push(`slide ${i + 1}: ${(ratio * 100).toFixed(3)}% differing pixels`);
    }
    expect(bad).toEqual([]);
  });
}

// Only registered when there is no external folder: shows up as skipped, with the reason.
if (!externalDecks().length) {
  test('assembled output matches Phase 1 output: external decks (INTERPOINT_TEST_DATA)', async () => {
    test.skip(true, skipReason() || 'no deck in INTERPOINT_TEST_DATA');
  });
}
