// Animated GIFs must actually animate on the stage, in Firefox and Chromium (PLAN T5).
// Decks: every deck with a GIF on a VISIBLE slide: the committed fixture (corpus/fixture-media.pptx, runs in CI)
// plus every external deck in INTERPOINT_TEST_DATA (the IES deck: slides 3, 4, 7, 8). The same visible-slide
// predicate picks the decks and the slides under test, so a deck whose GIFs sit only on hidden slides never counts.
// The Chrome-only freeze guard (real Google Chrome) lives in gif-chrome.spec.js.
import { test, expect } from '@playwright/test';
import { allDecks, skipReason } from '../support/testData.js';
import { frozenGifSlides, openDeck, visibleGifSlides } from '../support/viewer.js';

test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const decks = allDecks()
  .map((d) => ({ ...d, gifs: visibleGifSlides(d.path) }))
  .filter((d) => d.gifs.length > 0);

// A detection regression must fail, not turn into a skipped placeholder: the committed fixture always has GIFs.
test('the fixture deck is detected as a GIF deck', () => {
  expect(decks.map((d) => d.name)).toContain('fixture-media.pptx');
});

for (const deck of decks) {
  test(`GIF slides animate on the stage: ${deck.name}${deck.external ? ' (external)' : ''}`, async ({ page }) => {
    await openDeck(page, deck.path);
    await page.addStyleTag({ content: 'header,details,#sidebar{display:none!important}' }); // stage only
    const frozen = await frozenGifSlides(page, deck.gifs);
    console.log(`${deck.name}: GIF slides ${deck.gifs.map((i) => i + 1)}, frozen: ${frozen.length ? frozen : 'none'}`);
    expect(frozen, `slides whose picture never changed: ${frozen}`).toEqual([]);
  });
}

// Shows up as skipped, with the reason, when there is no external deck with a visible GIF.
if (!decks.some((d) => d.external)) {
  test('GIF slides animate on the stage: external decks (INTERPOINT_TEST_DATA)', async () => {
    test.skip(true, skipReason() || 'no external deck with a GIF on a visible slide');
  });
}
