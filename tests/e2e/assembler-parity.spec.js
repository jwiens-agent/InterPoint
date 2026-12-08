// Phase 2 gate: the assembled deck must look the same as the Phase 1 (library convert()) output.
// Each slide is frozen at step 0 / t=0 with the bridge's seek command, at a fixed viewport.
//
// Slides that embed a GIF are SKIPPED (they animate on their own and cannot be frozen from
// outside the sandboxed iframe). They are listed in the test output for manual review.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { allDecks, externalDecks, skipReason } from '../support/testData.js';

const decks = allDecks();
const TOLERANCE = 0.002; // fraction of differing pixels per slide
test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

/** Player-order indexes (hidden slides excluded) of slides that embed a GIF. */
function gifSlides(file) {
  const { slides, data } = renderSlides(loadPresentation(new Uint8Array(readFileSync(file)), {}), {});
  return slides
    .filter((_, i) => !data.slides[i].hidden)
    .map((html, k) => (html.includes('data:image/gif') ? k : -1))
    .filter((k) => k >= 0);
}

// Large images decode late, so capture until two consecutive frames are identical.
async function settledShot(page) {
  await page.evaluate(() => document.fonts.ready);
  let prev = await page.locator('#viewer').screenshot();
  for (let k = 0; k < 40; k++) {
    await page.waitForTimeout(150);
    const cur = await page.locator('#viewer').screenshot();
    if (prev.equals(cur)) return cur;
    prev = cur;
  }
  throw new Error('slide never settled');
}

async function capture(page, url, file, skip) {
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
    shots[i] = await settledShot(page);
  }
  return shots;
}

for (const deck of decks) {
  const f = deck.name;
  test(`assembled output matches Phase 1 output: ${f}${deck.external ? ' (external)' : ''}`, async ({ page }) => {
    const file = deck.path;
    const skip = new Set(gifSlides(file));
    if (skip.size) console.log(`${f}: GIF slides skipped, review manually: ${[...skip].map((k) => k + 1).join(', ')}`);
    const ref = await capture(page, '/?legacy', file, skip);
    const got = await capture(page, '/', file, skip);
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
