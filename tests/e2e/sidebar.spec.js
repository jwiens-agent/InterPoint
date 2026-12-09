// Phase 2: thumbnail sidebar (sandboxed, lazily loaded, click to jump, follows navigation).
import { test, expect } from '@playwright/test';
import { PNG } from 'pngjs';

test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const counter = (page) => page.locator('#counter');
const thumbs = (page) => page.locator('#thumbs .thumb');
async function open(page, file) {
  await page.goto('/');
  await page.setInputFiles('#file', file);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await expect(page.locator('#next')).toBeEnabled();
}

test('one thumbnail per presentation slide (hidden slides excluded)', async ({ page }) => {
  await open(page, 'corpus/objects.pptx'); // 18 slides, 1 hidden
  await expect(thumbs(page)).toHaveCount(17);
  await expect(thumbs(page).first().locator('.thumb-num')).toHaveText('1');
  await expect(thumbs(page).last().locator('.thumb-num')).toHaveText('17');
});

test('clicking a thumbnail opens that slide; keyboard Enter works too', async ({ page }) => {
  await open(page, 'corpus/sample.pptx');
  await thumbs(page).nth(4).click();
  await expect(counter(page)).toHaveText('Slide 5 of 19');
  await thumbs(page).nth(10).focus();
  await page.keyboard.press('Enter');
  await expect(counter(page)).toHaveText('Slide 11 of 19');
  await thumbs(page).nth(0).click();
  await expect(counter(page)).toHaveText('Slide 1 of 19');
});

test('the current slide is highlighted and follows toolbar navigation', async ({ page }) => {
  await open(page, 'corpus/text.pptx');
  const current = () => page.locator('#thumbs .thumb.current .thumb-num');
  await expect(current()).toHaveText('1');
  await page.click('#next');
  await expect(current()).toHaveText('2');
  await page.click('#last');
  await expect(current()).toHaveText('8');
  await expect(page.locator('#thumbs .thumb.current')).toHaveCount(1);
  await expect(page.locator('#thumbs .thumb.current')).toHaveAttribute('aria-current', 'true');
  await page.click('#first');
  await expect(current()).toHaveText('1');
});

test('thumbnails are sandboxed, inert, and actually render the slide', async ({ page }) => {
  await open(page, 'corpus/text.pptx');
  await expect(page.locator('#thumbs .thumb[data-pos="0"]')).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
  const sandboxes = await page.locator('#thumbs iframe').evaluateAll((fs) => fs.map((f) => f.getAttribute('sandbox')));
  expect(sandboxes.length).toBeGreaterThan(0);
  for (const s of sandboxes) {
    expect(s).toBe('allow-scripts');
    expect(s).not.toContain('allow-same-origin');
  }
  expect(await page.locator('#thumbs iframe').first().evaluate((f) => getComputedStyle(f).pointerEvents)).toBe('none');
  // converted slide HTML must not be in the app's own DOM
  expect(await page.evaluate(() => document.querySelectorAll('.pp-slide, .pp-deck').length)).toBe(0);
  // not blank: the thumbnail has real content (text slide on white)
  await expect(page.locator('#thumbs .thumb[data-pos="0"]')).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
  await expect
    .poll(async () => {
      const png = PNG.sync.read(await page.locator('#thumbs .thumb[data-pos="0"] .thumb-frame').screenshot());
      const colours = new Set();
      for (let i = 0; i < png.data.length; i += 4) colours.add((png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2]);
      return colours.size;
    }, { message: 'the thumbnail never showed real content' })
    .toBeGreaterThan(5);
  // same aspect ratio as the stage slide (16:9 here -> 160 x 90)
  const box = await page.locator('#thumbs .thumb[data-pos="0"] .thumb-frame').boundingBox();
  expect(Math.abs(box.width / box.height - 1280 / 720) < 0.05 || Math.abs(box.width / box.height - 4 / 3) < 0.05).toBe(true);
});

test('thumbnails load lazily as they scroll into view', async ({ page }) => {
  await open(page, 'corpus/animation.pptx'); // 54 slides
  const loaded = () => page.locator('#thumbs .thumb[data-loaded="1"]').count();
  await expect(page.locator('#thumbs .thumb[data-pos="0"]')).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
  // Lazy loading is bounded, not instant: wait until the number of loaded thumbnails stops growing.
  let initial = -1;
  await expect.poll(async () => { const n = await loaded(); const same = n === initial; initial = n; return same; }, { intervals: [250], timeout: 15000 }).toBe(true);
  expect(initial).toBeLessThan(54);
  expect(await page.locator('#thumbs iframe').count()).toBeLessThan(54);
  await page.locator('#thumbs .thumb').last().scrollIntoViewIfNeeded();
  await expect(page.locator('#thumbs .thumb[data-pos="53"]')).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
});

test('the sidebar can be hidden and shown, and opening a new deck rebuilds it', async ({ page }) => {
  await open(page, 'corpus/text.pptx');
  await expect(page.locator('#sidebar')).toBeVisible();
  await page.click('#toggleSidebar');
  await expect(page.locator('#sidebar')).toBeHidden();
  await page.click('#toggleSidebar');
  await expect(page.locator('#sidebar')).toBeVisible();
  await page.setInputFiles('#file', 'corpus/sample.pptx');
  await expect(page.locator('#status')).toContainText('sample.pptx');
  await expect(thumbs(page)).toHaveCount(19);
});
