// Phase 2: speaker-notes panel and #slide-N deep links.
import { test, expect } from '@playwright/test';
import { allDecks, skipReason } from '../support/testData.js';
import { deckInfo } from '../support/deckInfo.js';

const counter = (page) => page.locator('#counter');
async function open(page, url, file) {
  await page.goto(url);
  await page.setInputFiles('#file', file);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
}
const notesOf = (file) => deckInfo(file).notes;

// Decks with speaker notes: the first corpus deck that has some (fixture-media.pptx, runs in CI) plus every
// external deck that has some (INTERPOINT_TEST_DATA, e.g. the IES deck; only with the drive).
const hasNotes = (d) => d.path.endsWith('.pptx') && notesOf(d.path).some(Boolean);
const corpusWithNotes = allDecks().find((d) => !d.external && hasNotes(d));
const withNotes = [corpusWithNotes, ...allDecks().filter((d) => d.external && hasNotes(d))].filter(Boolean);

for (const deck of withNotes.length ? withNotes : [null]) {
  test.describe(`speaker notes${deck?.external ? ' (external)' : ''}${deck ? `: ${deck.name}` : ''}`, () => {
    test.skip(!deck, `no deck has speaker notes. ${skipReason()}`);

    test('panel shows the notes of the current slide, and a placeholder when empty', async ({ page }) => {
      test.setTimeout(180000); // external decks can be 82 MB
      const file = deck.path;
      const expected = notesOf(file);
      // The empty-notes placeholder needs a slide without notes; a deck with notes on every slide cannot show it.
      test.skip(!expected.some((n) => !n), `${deck.name}: notes on every slide, so there is no empty-notes case to check`);
      await open(page, '/', file);
      await expect(page.locator('#notesBox')).toBeVisible();
      await page.locator('#notesBox summary').click();
      await expect(page.locator('#next')).toBeEnabled(); // enabled once the deck reports in
      for (let i = 0; i < expected.length; i++) {
        await page.evaluate((index) => window.interpoint.viewer.cmd('goto', { index }), i);
        await expect(counter(page)).toHaveText(`Slide ${i + 1} of ${expected.length}`);
        if (expected[i]) await expect(page.locator('#notes')).toHaveText(expected[i]);
        else await expect(page.locator('#notes')).toHaveText('No notes for this slide.');
      }
    });
  });
}

// With no external deck with notes the run says so (a skipped test with the reason).
if (!withNotes.some((d) => d.external)) {
  test('speaker notes: external decks (INTERPOINT_TEST_DATA)', async () => {
    test.skip(true, skipReason() || 'no external deck has speaker notes');
  });
}

test('a deck without notes shows the placeholder', async ({ page }) => {
  await open(page, '/', 'corpus/text.pptx');
  await page.locator('#notesBox summary').click();
  await expect(page.locator('#notes')).toHaveText('No notes for this slide.');
});

test.describe('deep links', () => {
  test('the URL hash follows navigation', async ({ page }) => {
    await open(page, '/', 'corpus/text.pptx');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#slide-1');
    await page.click('#next');
    await expect(counter(page)).toHaveText('Slide 2 of 8');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#slide-2');
    await page.click('#last');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#slide-8');
  });

  test('a #slide-N link opens that slide once the deck is loaded', async ({ page }) => {
    await open(page, '/#slide-3', 'corpus/text.pptx');
    await expect(counter(page)).toHaveText('Slide 3 of 8');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#slide-3');
  });

  test('changing the hash navigates (back/forward, manual edit)', async ({ page }) => {
    await open(page, '/', 'corpus/text.pptx');
    await page.evaluate(() => (location.hash = '#slide-5'));
    await expect(counter(page)).toHaveText('Slide 5 of 8');
    await page.evaluate(() => (location.hash = '#slide-2'));
    await expect(counter(page)).toHaveText('Slide 2 of 8');
  });

  test('an out-of-range or invalid hash is ignored', async ({ page }) => {
    for (const h of ['#slide-99', '#slide-0', '#nonsense']) {
      await open(page, `/${h}`, 'corpus/text.pptx');
      await expect(counter(page)).toHaveText('Slide 1 of 8');
    }
  });

  test('a deck that replaces another starts at slide 1, ignoring the old position', async ({ page }) => {
    await open(page, '/#slide-3', 'corpus/text.pptx');
    await expect(counter(page)).toHaveText('Slide 3 of 8');
    await page.setInputFiles('#file', 'corpus/sample.pptx');
    await expect(page.locator('#status')).toContainText('sample.pptx');
    await expect(counter(page)).toHaveText('Slide 1 of 19');
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#slide-1');
  });

  test('the counter total excludes hidden slides from the start (no 18 -> 17 flicker)', async ({ page }) => {
    await open(page, '/', 'corpus/objects.pptx'); // 18 slides, 1 hidden
    await expect(counter(page)).toHaveText('Slide 1 of 17');
  });
});

