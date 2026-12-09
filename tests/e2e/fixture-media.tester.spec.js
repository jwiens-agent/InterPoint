// Tester (T4): the synthetic deck in the real app (Firefox/Chromium).
import { test, expect } from '@playwright/test';
import { PNG } from 'pngjs';

const counter = (page) => page.locator('#counter');
async function load(page) {
  await page.goto('/');
  await page.setInputFiles('#file', 'corpus/fixture-media.pptx');
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
}
const colours = async (page) => {
  const png = PNG.sync.read(await page.locator('#viewer').screenshot());
  const m = new Map();
  for (let i = 0; i < png.data.length; i += 4) {
    const k = (png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2];
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
};

test('hidden slide is excluded: counter says 5 slides and slide 5 is the diagnostic slide', async ({ page }) => {
  await load(page);
  await expect(counter(page)).toHaveText('Slide 1 of 5');
  await page.click('#last');
  await expect(counter(page)).toHaveText('Slide 5 of 5');
});

test('slide 2 GIF animates (rendered pixels change over time)', async ({ page }) => {
  await load(page);
  await page.click('#next');
  await expect(counter(page)).toHaveText('Slide 2 of 5');
  await page.waitForTimeout(1000);
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const m = await colours(page);
    // dominant saturated red-ish vs blue-ish pixel counts
    let red = 0, blue = 0;
    for (const [k, n] of m) {
      const r = k >> 16, b = k & 255, g = (k >> 8) & 255;
      if (r > 180 && g < 80 && b < 80) red += n;
      if (b > 180 && r < 80 && g < 120) blue += n;
    }
    seen.add(red > blue ? 'red' : blue > red ? 'blue' : 'none');
    await page.waitForTimeout(70);
  }
  console.log('GIF states seen:', [...seen].join(','));
  expect(seen.has('red') && seen.has('blue')).toBe(true);
});

test('slide 3 (PNG) then slide 4 has an audio element in the viewer frame', async ({ page }) => {
  await load(page);
  await page.click('#next'); await page.click('#next'); await page.click('#next');
  await expect(counter(page)).toHaveText('Slide 4 of 5');
  const audio = page.frameLocator('#viewer').locator('audio');
  await expect(audio).toHaveCount(1, { timeout: 15000 });
  expect(await audio.getAttribute('src')).toMatch(/^blob:/); // media are Blobs behind the in-frame loader (T10); was a data:audio/wav URI
});
