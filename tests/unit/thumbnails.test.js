import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { PLAYER_SOURCE } from '../../vendor/PPTX2HTML/src/generated/player-source.js';
import { toSlideRecords } from '../../src/assembler.js';
import { thumbnailDoc } from '../../src/thumbnails.js';

const rec = toSlideRecords(renderSlides(loadPresentation(new Uint8Array(readFileSync('corpus/sample.pptx')), {}), {}));

describe('thumbnailDoc', () => {
  const doc = (i) => thumbnailDoc({ record: rec.slides[i], css: rec.css, deck: rec.deck, playerSource: PLAYER_SOURCE });
  it('contains exactly one slide, in list mode, with the shared css and the player', () => {
    const html = doc(3);
    expect((html.match(/<section class="pp-slide[ "]/g) || []).length).toBe(1);
    expect(html).toContain('class="pp-deck pp-list"');
    expect(html).toContain(rec.css.slice(0, 200));
    expect(html).toContain(PLAYER_SOURCE.slice(0, 100));
  });
  it('carries only that slide: its player entry, and the slide size', () => {
    const data = JSON.parse(/id="pp-data">(.*?)<\/script>/s.exec(doc(3))[1]);
    expect(data.slides).toHaveLength(1);
    expect(data.slides[0]).toEqual(rec.slides[3].player);
    expect([data.width, data.height]).toEqual([rec.deck.width, rec.deck.height]);
  });
  it('removes the list margin/shadow so the slide fills the frame', () => {
    expect(doc(0)).toContain('.pp-list .pp-slide{margin:0!important;box-shadow:none!important}');
  });
});
