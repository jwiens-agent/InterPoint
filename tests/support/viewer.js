// Shared e2e helpers (PLAN T6): wait on the player's own state instead of sleeping.
import { expect } from '@playwright/test';
import { PNG } from 'pngjs';
import { deckInfo } from './deckInfo.js';

/** 0-based positions (among visible slides, as the player counts them) of slides that carry a GIF. */
export const visibleGifSlides = (path) => deckInfo(path).gifSlides;

/** Opens `file` in the app and waits until the player has reported its state (a seek sent earlier would be lost). */
export async function openDeck(page, file, url = '/') {
  await page.goto(url);
  await page.setInputFiles('#file', file);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await expect.poll(() => page.evaluate(() => !!window.interpoint.viewer.state)).toBe(true);
}

/** Slide + animation step the player reports, as one comparable string. */
const position = (page) => page.evaluate(() => { const s = window.interpoint.viewer.state; return s ? `${s.index}/${s.step}/${s.transition}` : ''; });

/** Clicks a navigation button and waits until the player reports something new: slide, step or transition (a click during a transition finishes it, a click during a step starts the next one), never a fixed sleep. */
export async function clickAndWaitForMove(page, selector) {
  const before = await position(page);
  await page.click(selector);
  await expect.poll(() => position(page), { message: `${selector}: the player did not move` }).not.toBe(before);
}


/** Screenshots `locator` until two consecutive frames are identical (late image decodes, fonts), then returns it. */
export async function settledShot(page, locator) {
  await page.evaluate(() => document.fonts.ready);
  let prev = await locator.screenshot();
  let settled = null;
  await expect
    .poll(async () => {
      const cur = await locator.screenshot();
      if (prev.equals(cur)) settled = cur;
      prev = cur;
      return !!settled;
    }, { message: 'the picture never settled', timeout: 30000, intervals: [100, 150] })
    .toBe(true);
  return settled;
}

/**
 * Seeks to each slide in `slides` (0-based, visible-slide positions) and reports which ones never changed
 * their picture. The picture is sampled at irregular gaps, so a GIF whose cycle divides a fixed gap (the
 * fixture: 2 x 100 ms) cannot alias to "no change"; sampling stops at the first change. The wait before
 * sampling polls the stage until it has painted real content, it is not a sleep.
 */
export async function frozenGifSlides(page, slides) {
  const stage = page.locator('#viewer');
  const frozen = [];
  for (const i of slides) {
    await page.evaluate((index) => window.interpoint.viewer.cmd('seek', { index }), i);
    await expect.poll(() => page.evaluate(() => window.interpoint.viewer.state?.index)).toBe(i);
    await settledOrAnimating(page, stage);
    const first = PNG.sync.read(await stage.screenshot()).data;
    // An animating GIF changes repeatedly; a late decode or a settling layout changes once. Two changes within
    // the sampling window (each screenshot is itself the sampling interval) count as animating.
    let prev = first;
    let changes = 0;
    for (let k = 0; k < 14 && changes < 2; k++) {
      const cur = PNG.sync.read(await stage.screenshot()).data;
      if (!cur.equals(prev)) changes++;
      prev = cur;
    }
    if (changes < 2) frozen.push(i + 1);
  }
  return frozen;
}

// The stage has painted when it holds more than a flat colour (a GIF slide never "settles": it animates).
async function settledOrAnimating(page, stage) {
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(async () => {
      const d = PNG.sync.read(await stage.screenshot()).data;
      const seen = new Set();
      for (let p = 0; p < d.length && seen.size < 6; p += 4) seen.add((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]);
      return seen.size > 5;
    }, { message: 'the slide never painted', timeout: 30000 })
    .toBe(true);
}
