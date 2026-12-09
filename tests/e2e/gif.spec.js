// Animated GIFs must actually animate on the stage, in Firefox and Chromium (PLAN T5).
// Decks: every deck with a GIF on a VISIBLE slide: the committed fixture (corpus/fixture-media.pptx, runs in CI)
// plus every external deck in INTERPOINT_TEST_DATA (the IES deck: slides 3, 4, 7, 8). The same visible-slide
// predicate picks the decks and the slides under test, so a deck whose GIFs sit only on hidden slides never counts.
// The Chrome-only freeze guard (real Google Chrome) lives in gif-chrome.spec.js.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { allDecks, skipReason } from '../support/testData.js';

test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

/** 0-based positions (among visible slides, as the player counts them) of slides that carry a GIF. */
function visibleGifSlides(path) {
  const { slides, data } = renderSlides(loadPresentation(new Uint8Array(readFileSync(path)), {}), {});
  return slides.filter((_, i) => !data.slides[i].hidden).map((h, k) => (h.includes('data:image/gif') ? k : -1)).filter((k) => k >= 0);
}

const decks = allDecks()
  .map((d) => ({ ...d, gifs: visibleGifSlides(d.path) }))
  .filter((d) => d.gifs.length > 0);

for (const deck of decks) {
  test(`GIF slides animate on the stage: ${deck.name}${deck.external ? ' (external)' : ''}`, async ({ page }) => {
    await page.goto('/');
    await page.setInputFiles('#file', deck.path);
    await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
    await expect.poll(() => page.evaluate(() => !!window.interpoint.viewer.state)).toBe(true);
    await page.addStyleTag({ content: 'header,details,#sidebar{display:none!important}' }); // stage only
    const frozen = [];
    for (const i of deck.gifs) {
      await page.evaluate((index) => window.interpoint.viewer.cmd('seek', { index }), i);
      await expect.poll(() => page.evaluate(() => window.interpoint.viewer.state?.index)).toBe(i);
      await page.waitForTimeout(1500);
      const shots = [];
      // Irregular gaps, so a GIF whose cycle divides a fixed gap (the fixture: 2 x 100 ms) cannot alias to "no change".
      for (let k = 0; k < 14; k++) {
        shots.push(PNG.sync.read(await page.locator('#viewer').screenshot()).data);
        await page.waitForTimeout(23 + ((k * 47) % 61));
      }
      if (shots.every((s) => s.equals(shots[0]))) frozen.push(i + 1);
    }
    console.log(`${deck.name}: GIF slides ${deck.gifs.map((i) => i + 1)}, frozen: ${frozen.length ? frozen : 'none'}`);
    expect(frozen, `slides whose picture never changed: ${frozen}`).toEqual([]);
  });
}

// Shows up as skipped, with the reason, when there is no external deck with a visible GIF.
if (!decks.some((d) => d.external)) {
  test('GIF slides animate on the stage: external decks (INTERPOINT_TEST_DATA)', async () => {
    test.skip(true, skipReason() || 'no external deck with a GIF on a visible slide');
  });
}
