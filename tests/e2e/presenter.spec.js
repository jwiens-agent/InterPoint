// Phase 2: presenter window (current slide, notes, timer), synced both ways with the main window.
import { test, expect } from '@playwright/test';
import { allDecks, skipReason } from '../support/testData.js';
import { PNG } from 'pngjs';
import { deckInfo } from '../support/deckInfo.js';

test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const counter = (page) => page.locator('#counter');
async function openMain(page, file = 'corpus/text.pptx') {
  await page.goto('/');
  await page.setInputFiles('#file', file);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await expect(page.locator('#next')).toBeEnabled();
}
async function openPresenter(page) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.click('#presenter')]);
  await popup.waitForLoadState();
  return popup;
}
const notesOf = (file) => deckInfo(file).notes;

// The presenter shows the presentation's own title, or the file name when it has none.
const titleOf = (file) => deckInfo(file).title || file.split('/').pop();

test('the Presenter button is disabled until a deck is open', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#presenter')).toBeDisabled();
  await page.setInputFiles('#file', 'corpus/text.pptx');
  await expect(page.locator('#presenter')).toBeEnabled();
});

test('shows the current slide (sandboxed), counter, title and notes placeholder', async ({ page }) => {
  await openMain(page);
  const p = await openPresenter(page);
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8');
  await expect(p.locator('#slideBox iframe')).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
  expect(await p.locator('#slideBox iframe').getAttribute('sandbox')).toBe('allow-scripts');
  await expect(p.locator('#title')).toHaveText(titleOf('corpus/text.pptx'));
  await expect(p.locator('#notes')).toHaveText('No notes for this slide.');
  await expect(p.locator('#message')).toBeHidden();
  // converted slide HTML never enters the presenter page's own DOM
  expect(await p.evaluate(() => document.querySelectorAll('.pp-slide, .pp-deck').length)).toBe(0);
  // the slide really rendered (not blank) and fills the pane in the right aspect ratio
  await expect
    .poll(async () => {
      const png = PNG.sync.read(await p.locator('#slideBox').screenshot());
      const colours = new Set();
      for (let i = 0; i < png.data.length; i += 4) colours.add((png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2]);
      return colours.size;
    }, { message: 'the presenter slide never showed real content' })
    .toBeGreaterThan(5);
  const box = await p.locator('#slideBox').boundingBox();
  expect(Math.abs(box.width / box.height - 16 / 9)).toBeLessThan(0.05);
});

test('stays in sync both ways: main -> presenter and presenter -> main', async ({ page }) => {
  await openMain(page);
  const p = await openPresenter(page);
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8');
  const urlOf = () => p.locator('#slideBox iframe').getAttribute('data-slide'); // which slide the presenter frame holds
  const first = await urlOf();

  // main -> presenter
  await page.click('#next');
  await expect(counter(page)).toHaveText('Slide 2 of 8');
  await expect(p.locator('#counter')).toHaveText('Slide 2 of 8');
  await expect.poll(urlOf).not.toBe(first);
  await page.click('#last');
  await expect(p.locator('#counter')).toHaveText('Slide 8 of 8');

  // presenter -> main: buttons
  await p.click('#p-prev');
  await expect(counter(page)).toHaveText('Slide 7 of 8');
  await expect(p.locator('#counter')).toHaveText('Slide 7 of 8');
  await p.click('#p-first');
  await expect(counter(page)).toHaveText('Slide 1 of 8');
  await p.click('#p-next');
  await expect(counter(page)).toHaveText('Slide 2 of 8');
  await p.click('#p-last');
  await expect(counter(page)).toHaveText('Slide 8 of 8');

  // presenter -> main: keyboard
  await p.locator('body').click();
  await p.keyboard.press('Home');
  await expect(counter(page)).toHaveText('Slide 1 of 8');
  await p.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText('Slide 2 of 8');
  await p.keyboard.press('ArrowLeft');
  await expect(counter(page)).toHaveText('Slide 1 of 8');
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8');
});

test('a thumbnail click in the main window moves the presenter too', async ({ page }) => {
  await openMain(page, 'corpus/sample.pptx');
  const p = await openPresenter(page);
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 19');
  await page.locator('#thumbs .thumb').nth(6).click();
  await expect(p.locator('#counter')).toHaveText('Slide 7 of 19');
});

// Decks with speaker notes: the first corpus deck that has some (fixture-media.pptx, runs in CI) plus every
// external deck that has some (INTERPOINT_TEST_DATA, e.g. the IES deck; only with the drive).
const hasNotes = (d) => d.path.endsWith('.pptx') && notesOf(d.path).some(Boolean);
const corpusWithNotes = allDecks().find((d) => !d.external && hasNotes(d));
const withNotes = [corpusWithNotes, ...allDecks().filter((d) => d.external && hasNotes(d))].filter(Boolean);

for (const deck of withNotes.length ? withNotes : [null]) {
  test.describe(`speaker notes in the presenter${deck?.external ? ' (external)' : ''}${deck ? `: ${deck.name}` : ''}`, () => {
    test.skip(!deck, `no deck has speaker notes. ${skipReason()}`);
    test('notes follow the slide', async ({ page }) => {
      test.setTimeout(180000); // external decks can be 82 MB
      const file = deck.path;
      const expected = notesOf(file);
      await openMain(page, file);
      const p = await openPresenter(page);
      for (const i of [0, 1, 2, expected.length - 1]) {
        await page.evaluate((index) => window.interpoint.viewer.cmd('goto', { index }), i);
        await expect(p.locator('#counter')).toHaveText(`Slide ${i + 1} of ${expected.length}`);
        await expect(p.locator('#notes')).toHaveText(expected[i] || 'No notes for this slide.');
      }
    });
  });
}

// With no external deck with notes the run says so (a skipped test with the reason).
if (!withNotes.some((d) => d.external)) {
  test('speaker notes in the presenter: external decks (INTERPOINT_TEST_DATA)', async () => {
    test.skip(true, skipReason() || 'no external deck has speaker notes');
  });
}

test('timer runs, pauses, resumes and resets', async ({ page }) => {
  await openMain(page);
  const p = await openPresenter(page);
  const t = () => p.locator('#timer').textContent();
  await expect.poll(t, { timeout: 8000 }).not.toBe('00:00'); // running from the moment the window opens
  await p.click('#p-pause');
  await expect(p.locator('#p-pause')).toHaveText('Resume');
  const frozen = await t();
  await p.waitForTimeout(2200); // negative check: the clock must stay put across two full 1 s ticks (an observation window, not a sync wait)
  expect(await t()).toBe(frozen);
  await p.click('#p-pause');
  await expect.poll(t, { timeout: 8000 }).not.toBe(frozen);
  await p.click('#p-reset');
  await expect.poll(t).toBe('00:00');
});

test('opening a different deck updates the presenter', async ({ page }) => {
  await openMain(page);
  const p = await openPresenter(page);
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8');
  await page.setInputFiles('#file', 'corpus/sample.pptx');
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 19', { timeout: 30000 });
  await expect(p.locator('#title')).toHaveText(titleOf('corpus/sample.pptx'));
  await expect(p.locator('#slideBox iframe')).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
});

test('clicking Presenter again reuses the window; closing it leaves the main window working', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openMain(page);
  const p = await openPresenter(page);
  const opened = [];
  context.on('page', (pg) => opened.push(pg));
  await page.click('#presenter');
  // The second click re-opens the named window (a reload). The page.evaluate round trip below orders the click:
  // a new window would have fired the `page` event by now. (toHaveText('Slide 1 of 8') does not wait for the
  // reload: the old document already shows that text.)
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8');
  await page.evaluate(() => 1);
  expect(opened).toEqual([]);
  expect(context.pages().length).toBe(2);
  await p.close();
  await page.click('#next');
  await expect(counter(page)).toHaveText('Slide 2 of 8');
  await page.click('#next');
  await expect(counter(page)).toHaveText('Slide 3 of 8');
  expect(errors).toEqual([]);
});

test('a presenter window opened with no deck waits, then picks the deck up', async ({ page, context }) => {
  await page.goto('/');
  const p = await context.newPage();
  await p.goto('/presenter.html');
  await expect(p.locator('#message')).toBeVisible();
  await expect(p.locator('#p-next')).toBeDisabled();
  await page.setInputFiles('#file', 'corpus/text.pptx');
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8', { timeout: 30000 });
  await expect(p.locator('#message')).toBeHidden();
});

test('forged channel messages: unknown commands are ignored, valid ones work', async ({ page }) => {
  await openMain(page);
  const p = await openPresenter(page);
  await expect(p.locator('#counter')).toHaveText('Slide 1 of 8');
  // Records every counter text both windows show, so "the forged commands changed nothing" is proved by the
  // history, not by waiting. BroadcastChannel delivers in order: once the valid command below has taken effect,
  // every forged message before it has been handled.
  const record = () => {
    window.__counters = [document.getElementById('counter').textContent];
    new MutationObserver(() => window.__counters.push(document.getElementById('counter').textContent)).observe(document.getElementById('counter'), { childList: true, characterData: true, subtree: true });
  };
  await page.evaluate(record);
  await p.evaluate(record);
  await p.evaluate(() => {
    const ch = new BroadcastChannel('interpoint-sync');
    ch.postMessage({ type: 'cmd', cmd: 'seek', index: 5 });
    ch.postMessage({ type: 'cmd', cmd: 'goto', index: -3 });
    ch.postMessage({ type: 'cmd', cmd: 'goto', index: '4' });
    ch.postMessage({ type: 'cmd', cmd: '<img src=x onerror=alert(1)>' });
    ch.postMessage({ type: 'deck', deck: { total: 'x' } }); // malformed deck is dropped by the presenter itself
    ch.postMessage({ type: 'state', index: 2, doc: { html: 5, media: { x: 1 } } }); // a malformed document drops the whole state message
    ch.postMessage({ type: 'cmd', cmd: 'goto', index: 4 }); // the one valid command
    ch.close();
  });
  await expect(counter(page)).toHaveText('Slide 5 of 8');
  await expect(p.locator('#counter')).toHaveText('Slide 5 of 8');
  const history = (pg) => pg.evaluate(() => window.__counters).then((h) => h.filter((t, i, a) => t !== a[i - 1]));
  expect(await history(page)).toEqual(['Slide 1 of 8', 'Slide 5 of 8']);
  expect(await history(p)).toEqual(['Slide 1 of 8', 'Slide 5 of 8']);
});
