import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const decks = readdirSync('corpus').filter((n) => /\.(pptx|ppsx|potx)$/.test(n));
const baseline = Object.fromEntries(JSON.parse(readFileSync('logs/baseline.json', 'utf8')).map((r) => [r.file, r.slides]));
const counter = (page) => page.locator('#counter');
const pos = async (page) => {
  const m = (await counter(page).textContent()).match(/Slide (\d+) of (\d+)/);
  return m ? { i: +m[1], n: +m[2] } : null;
};

async function load(page, file) {
  await page.goto('/');
  await page.setInputFiles('#file', file);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
}

for (const f of decks) {
  test(`import + navigate ${f}`, async ({ page }) => {
    await load(page, `corpus/${f}`);
    await expect(counter(page)).toHaveText(/Slide 1 of \d+/);
    const { n } = await pos(page);
    expect(n).toBeGreaterThan(0);
    if (baseline[f]) expect(n).toBeLessThanOrEqual(baseline[f]);

    // forward to the last slide (animation steps may need several clicks per slide)
    for (let k = 0; k < 600 && (await pos(page)).i < n; k++) {
      await page.click('#next');
      await page.waitForTimeout(60);
    }
    expect((await pos(page)).i).toBe(n);
    // last button / first button
    await page.click('#first');
    await expect(counter(page)).toHaveText(`Slide 1 of ${n}`);
    await page.click('#last');
    await expect(counter(page)).toHaveText(`Slide ${n} of ${n}`);
    // back with prev to slide 1
    for (let k = 0; k < 600 && (await pos(page)).i > 1; k++) {
      await page.click('#prev');
      await page.waitForTimeout(60);
    }
    expect((await pos(page)).i).toBe(1);
  });
}

test('keyboard navigation inside the deck', async ({ page }) => {
  await load(page, 'corpus/text.pptx');
  await page.locator('#viewer').focus();
  await page.keyboard.press('End');
  const { n } = await pos(page);
  await expect(counter(page)).toHaveText(`Slide ${n} of ${n}`);
  await page.keyboard.press('Home');
  await expect(counter(page)).toHaveText(`Slide 1 of ${n}`);
});

test('fullscreen toggles', async ({ page }) => {
  await load(page, 'corpus/text.pptx');
  await page.click('#fs');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  // the toolbar is hidden while the stage is fullscreen; leave as the user would (Esc / exit API)
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});

test('invalid files show an error and the app keeps working', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#file', { name: 'bad.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') });
  await expect(page.locator('#status')).toContainText('not a valid PowerPoint file');
  await page.setInputFiles('#file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(page.locator('#status')).toContainText('not a .pptx');
  // valid ZIP signature but corrupt body -> converter error
  await page.setInputFiles('#file', { name: 'corrupt.pptx', mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(200, 7)]) });
  await expect(page.locator('#status')).toContainText('Could not convert', { timeout: 30000 });
  // still works afterwards
  await page.setInputFiles('#file', 'corpus/text.pptx');
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 60000 });
  await expect(counter(page)).toHaveText(/Slide 1 of \d+/);
});

test('large deck conversion does not freeze the page', async ({ page }) => {
  const big = decks.map((d) => [d, readFileSync(`corpus/${d}`).length]).sort((a, b) => b[1] - a[1])[0][0];
  await page.goto('/');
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
  });
  await page.setInputFiles('#file', `corpus/${big}`);
  await expect(page.locator('#busy')).toBeVisible();
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await page.waitForTimeout(3000); // let the iframe finish parsing
  const gap = await page.evaluate(() => window.__gap);
  console.log(`${big}: worst frame gap converting ${gap.busy.toFixed(0)} ms, displaying ${gap.show.toFixed(0)} ms`);
  // Conversion runs in the worker, so the page must stay responsive.
  expect(gap.busy).toBeLessThan(1000);
  // Displaying inline data-URI HTML is heavy (known; fixed by mediaUrl blobs in Phase 3, risk R6).
  expect(gap.show).toBeLessThan(3000);
});

test('advancing past the last slide stays on it (no black screen); prev still works', async ({ page }) => {
  await load(page, 'corpus/text.pptx');
  await page.click('#last');
  const { n } = await pos(page);
  await expect(counter(page)).toHaveText(`Slide ${n} of ${n}`);
  const shot = async () => {
    await page.waitForTimeout(400);
    return page.locator('#viewer').screenshot();
  };
  // "blank" = the black end-of-show overlay: >=99% of pixels near-black (a faint edge line can remain).
  // A merely plain slide (e.g. white) must not count.
  const blank = (png) => {
    const { data, width, height } = PNG.sync.read(png);
    let off = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 8 || data[i + 1] > 8 || data[i + 2] > 8) off++;
    return off / (width * height) < 0.01;
  };
  // Next first plays the last slide's remaining animation steps; settle those, then go past the end.
  const steps = await page.evaluate(() => window.interpoint.viewer.state.steps);
  for (let k = 0; k <= steps; k++) {
    await page.click('#next');
    await page.waitForTimeout(300);
  }
  const lastShot = await shot();
  expect(blank(lastShot)).toBe(false);
  for (let k = 0; k < 4; k++) await page.click('#next'); // past the end, repeatedly
  const after = await shot();
  expect(blank(after)).toBe(false);
  expect(after.equals(lastShot)).toBe(true);
  await expect(counter(page)).toHaveText(`Slide ${n} of ${n}`);
  await page.click('#prev');
  await expect(counter(page)).toHaveText(`Slide ${n - 1} of ${n}`);
  expect(blank(await shot())).toBe(false);
});

test('state messages from another deck (wrong token) are ignored', async ({ page }) => {
  await load(page, 'corpus/text.pptx');
  await expect(counter(page)).toHaveText('Slide 1 of 8');
  // Forge a report from inside the viewer frame (so the browser sets a genuine `source`) that
  // carries a stale token. Firefox rejects a MessageEvent built with a cross-origin `source`.
  await page.frameLocator('#viewer').locator('body').evaluate(() => {
    parent.postMessage(
      { interpoint: 'state', token: 'stale', state: { index: 5, total: 99, slide: 5, step: 0, steps: 0, running: false } },
      '*',
    );
  });
  await page.waitForTimeout(200);
  await expect(counter(page)).toHaveText('Slide 1 of 8');
  // real navigation still works
  await page.click('#next');
  await expect(counter(page)).toHaveText('Slide 2 of 8');
});
