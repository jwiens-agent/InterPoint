// Chrome-only guard for the GIF freeze fix (src/gifFix.js). Run only by the `chrome` project
// (channel 'chrome' = the installed Google Chrome). Chrome freezes a GIF painted as an SVG pattern
// fill inside the sandboxed iframe; Firefox and Playwright's bundled Chromium do not, so only real
// Chrome can catch a regression. Skips with a printed reason when Chrome is not installed.
// Decks: every deck with a GIF on a visible slide (the committed fixture, plus external decks).
//
// MEASURED (PLAN T5, throwaway branch throwaway/t5-gif-guard, CI run 48185164512): with unfreezeGifs
// disabled, this guard still PASSED on the fixture deck in CI's Google Chrome (headless, ubuntu-latest).
// So the fixture GIF does not reproduce the freeze there: the guard is NOT effective in CI, and
// PLAN rule G applies (a task that changes the GIF markup needs the owner's checklist O1 in real Chrome).
// See docs/E2E_COVERAGE.md.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { allDecks, skipReason } from '../support/testData.js';

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/opt/google/chrome/chrome'].filter(Boolean);
const haveChrome = CHROME.some((p) => existsSync(p));
if (!haveChrome) console.log('[chrome] Google Chrome is not installed: skipping the Chrome GIF guard');

function visibleGifSlides(path) {
  const { slides, data } = renderSlides(loadPresentation(new Uint8Array(readFileSync(path)), {}), {});
  return slides.filter((_, i) => !data.slides[i].hidden).map((h, k) => (h.includes('data:image/gif') ? k : -1)).filter((k) => k >= 0);
}

test.skip(!haveChrome, 'Google Chrome is not installed');
test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const decks = haveChrome
  ? allDecks()
      .map((d) => ({ ...d, gifs: visibleGifSlides(d.path) }))
      .filter((d) => d.gifs.length > 0)
  : [];

for (const deck of decks) {
  test(`GIF slides animate in Google Chrome: ${deck.name}${deck.external ? ' (external)' : ''}`, async ({ page }) => {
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
    console.log(`[chrome] ${deck.name}: GIF slides ${deck.gifs.map((i) => i + 1)}, frozen: ${frozen.length ? frozen : 'none'}`);
    expect(frozen, `slides whose picture never changed in Chrome: ${frozen}`).toEqual([]);
  });
}

if (!haveChrome || !decks.length) {
  test('GIF slides animate in Google Chrome: skipped', async () => {
    test.skip(true, haveChrome ? `no deck with a GIF on a visible slide. ${skipReason()}` : 'Google Chrome is not installed');
  });
}
