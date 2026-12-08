// Animated GIFs must actually animate on the stage. Chrome freezes a GIF painted as an SVG pattern
// fill inside the sandboxed iframe (Firefox does not), so the assembler path rewrites them
// (src/gifFix.js). Uses the first deck with GIF slides (corpus, then INTERPOINT_TEST_DATA: the large IES deck); skipped when none.
// Needs the real Google Chrome (channel 'chrome'): Playwright's bundled Chromium animates them either way,
// so it cannot catch this bug. Skipped when Chrome is not installed.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { allDecks, skipReason } from '../support/testData.js';

const hasGif = (path) => {
  const { slides } = renderSlides(loadPresentation(new Uint8Array(readFileSync(path)), {}), {});
  return slides.some((h) => h.includes('data:image/gif'));
};
// First deck (corpus, then INTERPOINT_TEST_DATA) with a GIF slide, e.g. the IES deck.
const FILE = allDecks().find((d) => hasGif(d.path))?.path;
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/opt/google/chrome/chrome'].filter(Boolean);
// channel 'chrome' cannot apply to Firefox; T5 restructures this spec.
test.skip(({ browserName }) => browserName !== 'chromium', 'needs the chromium project: channel "chrome" cannot apply to Firefox');
test.skip(!FILE, `no deck with a GIF slide. ${skipReason()}`);
test.skip(!CHROME.some((p) => existsSync(p)), 'Google Chrome is not installed');
test.use({ channel: 'chrome', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

function gifSlides() {
  const { slides, data } = renderSlides(loadPresentation(new Uint8Array(readFileSync(FILE)), {}), {});
  return slides.filter((_, i) => !data.slides[i].hidden).map((h, k) => (h.includes('data:image/gif') ? k : -1)).filter((k) => k >= 0);
}

test('GIF slides animate on the stage', async ({ page }) => {
  const idx = gifSlides();
  expect(idx.length).toBeGreaterThan(0);
  await page.goto('/');
  await page.setInputFiles('#file', FILE);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await expect.poll(() => page.evaluate(() => !!window.interpoint.viewer.state)).toBe(true);
  await page.addStyleTag({ content: 'header,details,#sidebar{display:none!important}' }); // stage only
  const frozen = [];
  for (const i of idx) {
    await page.evaluate((index) => window.interpoint.viewer.cmd('seek', { index }), i);
    await expect.poll(() => page.evaluate(() => window.interpoint.viewer.state?.index)).toBe(i);
    await page.waitForTimeout(1500);
    const shots = [];
    for (let k = 0; k < 6; k++) {
      shots.push(PNG.sync.read(await page.locator('#viewer').screenshot()));
      await page.waitForTimeout(300);
    }
    let changed = 0;
    for (let k = 1; k < shots.length; k++) for (let p = 0; p < shots[0].data.length; p += 16) if (shots[k].data[p] !== shots[0].data[p]) changed++;
    if (changed === 0) frozen.push(i + 1);
  }
  expect(frozen, `slides whose picture never changed: ${frozen}`).toEqual([]);
});
