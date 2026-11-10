// Animated GIFs must actually animate on the stage. Chrome freezes a GIF painted as an SVG pattern
// fill inside the sandboxed iframe (Firefox does not), so the assembler path rewrites them
// (src/gifFix.js). Uses the large IES deck, which has GIF slides; skipped if it is not in corpus/.
// Needs the real Google Chrome (channel 'chrome'): Playwright's bundled Chromium animates them either way,
// so it cannot catch this bug. Skipped when Chrome is not installed.
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';

const FILE = 'corpus/IES-ASHRAE 209 Presentation_11.13.2026.pptx';
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/opt/google/chrome/chrome'].filter(Boolean);
test.skip(!existsSync(FILE), 'IES deck not in corpus/');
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
