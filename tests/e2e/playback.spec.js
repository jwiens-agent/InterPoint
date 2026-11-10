// Phase 2 gate: animations and transitions still play in the assembled deck (not just frozen frames).
// The same checks run on the Phase 1 reference path (?legacy) so any difference shows up as a
// failure in one mode only.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';

const FILE = 'corpus/animation.pptx';
const slides = renderSlides(loadPresentation(new Uint8Array(readFileSync(FILE)), {}), {}).data.slides.filter((s) => !s.hidden);
const hasTransition = (s) => !!(s.transition && s.transition.type && s.transition.type !== 'none');
// A transition plays when Next leaves a slide with no animation steps left (otherwise Next plays a step first).
const stepsOf = (s) => (s.timing ? s.timing.main.length : 0);
const transIdx = slides.findIndex((s, i) => i > 0 && hasTransition(s) && stepsOf(slides[i - 1]) === 0);
const stepIdx = slides.findIndex((s) => stepsOf(s) > 0);
const state = (page) => page.evaluate(() => window.interpoint.viewer.state);

for (const [mode, url] of [['assembled', '/'], ['legacy reference', '/?legacy']]) {
  test.describe(mode, () => {
    test.beforeEach(async ({ page }) => {
      expect(transIdx).toBeGreaterThan(0); // the corpus deck must actually contain what we test
      expect(stepIdx).toBeGreaterThanOrEqual(0);
      await page.goto(url);
      await page.setInputFiles('#file', FILE);
      await expect(page.locator('#status')).toContainText('converted in', { timeout: 60000 });
      await expect(page.locator('#next')).toBeEnabled();
    });

    test('a slide transition plays when advancing into a slide that has one', async ({ page }) => {
      const expected = slides[transIdx].transition.type;
      await page.evaluate((i) => window.interpoint.viewer.cmd('seek', { index: i }), transIdx - 1);
      await expect.poll(async () => (await state(page)).index).toBe(transIdx - 1);
      expect((await state(page)).transition).toBeNull(); // seek is instant: nothing playing yet
      await page.click('#next');
      // the player reports the running transition (1 s long, bridge polls every 100 ms)
      await expect.poll(async () => (await state(page)).transition, { timeout: 3000, intervals: [50] }).toBe(expected);
      expect((await state(page)).running).toBe(true);
      // ...and it finishes by itself on the target slide
      await expect.poll(async () => (await state(page)).running, { timeout: 5000 }).toBe(false);
      const s = await state(page);
      expect([s.index, s.transition]).toEqual([transIdx, null]);
    });

    test('animation steps play one Next at a time, then Next moves to the following slide', async ({ page }) => {
      const steps = slides[stepIdx].timing.main.length;
      await page.evaluate((i) => window.interpoint.viewer.cmd('seek', { index: i }), stepIdx);
      await expect.poll(async () => (await state(page)).index).toBe(stepIdx);
      let s = await state(page);
      expect([s.step, s.steps]).toEqual([0, steps]);
      for (let k = 1; k <= steps; k++) {
        await page.click('#next');
        // each click runs exactly one step, which then completes
        await expect.poll(async () => (await state(page)).step, { timeout: 15000 }).toBe(k);
        await expect.poll(async () => (await state(page)).running, { timeout: 15000 }).toBe(false);
        expect((await state(page)).index).toBe(stepIdx); // still on the same slide
      }
      await page.click('#next'); // all steps done: now it advances
      await expect.poll(async () => (await state(page)).index, { timeout: 5000 }).toBe(stepIdx + 1);
      await expect(page.locator('#counter')).toHaveText(`Slide ${stepIdx + 2} of ${slides.length}`);
    });

    test('going back replays steps in reverse before leaving the slide', async ({ page }) => {
      const steps = slides[stepIdx].timing.main.length;
      // seek(slide, step, t) = "step is in progress at time t"; a large t finishes the last step
      await page.evaluate(([i, st]) => window.interpoint.viewer.cmd('seek', { index: i, step: st, t: 600000 }), [stepIdx, steps - 1]);
      await expect.poll(async () => (await state(page)).step).toBe(steps);
      await page.click('#prev');
      await expect.poll(async () => (await state(page)).step, { timeout: 5000 }).toBe(steps - 1);
      expect((await state(page)).index).toBe(stepIdx);
    });
  });
}
