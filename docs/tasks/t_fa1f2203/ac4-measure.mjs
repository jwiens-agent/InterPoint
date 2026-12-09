// AC4 measurement: IES deck in Firefox. Prints worst frame gap while converting / displaying and the time to usable.
// Usage (preview server on :4173 serving a build): INTERPOINT_TEST_DATA=... node docs/tasks/t_fa1f2203/ac4-measure.mjs
import { firefox } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.INTERPOINT_TEST_DATA;
const file = join(dir, readdirSync(dir).find((f) => /^IES.*\.pptx$/.test(f)));
const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:4173/');
await page.evaluate(() => {
  window.__gap = { busy: 0, show: 0 };
  let last = performance.now();
  const tick = (t) => {
    const phase = document.getElementById('stage').classList.contains('busy') ? 'busy' : 'show';
    window.__gap[phase] = Math.max(window.__gap[phase], t - last);
    last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__t0 = performance.now();
});
await page.setInputFiles('#file', file);
await page.waitForFunction(() => document.getElementById('status').textContent.includes('converted in'), null, { timeout: 120000 });
const converted = await page.evaluate(() => performance.now() - window.__t0);
await page.waitForFunction(() => !!window.interpoint.viewer.state, null, { timeout: 120000 });
const usable = await page.evaluate(() => performance.now() - window.__t0);
await page.waitForFunction(() => !document.getElementById('stage').classList.contains('busy'));
const gap = await page.evaluate(() => window.__gap);
const total = await page.evaluate(() => window.interpoint.viewer.state.total);
console.log(JSON.stringify({ slides: total, convertedMs: Math.round(converted), usableMs: Math.round(usable), gapConvertingMs: Math.round(gap.busy), gapDisplayingMs: Math.round(gap.show) }));
const pics = [];
for (const pos of [2, 3, 6, 7]) {
  await page.evaluate((index) => window.interpoint.viewer.cmd('goto', { index }), pos);
  await page.waitForFunction((i) => window.interpoint.viewer.state?.index === i, pos);
  await page.waitForTimeout(500);
  pics.push(...(await page.frameLocator('#viewer').locator('body').evaluate(() => [...document.querySelectorAll('img, image')].map((i) => (i.currentSrc || i.getAttribute('href') || i.src || '').startsWith('blob:') && (i.tagName === 'IMG' ? i.complete && i.naturalWidth > 0 : true)))));
}
console.log(JSON.stringify({ stageImgs: pics.length, loadedBlobImgs: pics.filter(Boolean).length }));
await browser.close();
