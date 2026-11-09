import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPresentation, renderSlides, convert } from '../../vendor/PPTX2HTML/src/index.js';
import { PLAYER_SOURCE } from '../../vendor/PPTX2HTML/src/generated/player-source.js';
import { assembleDeck, toSlideRecords } from '../../src/assembler.js';

const small = ['text.pptx', 'objects.pptx', 'drawing.pptx', 'sample.pptx', 'animation.pptx'];
const parse = (html) => {
  const sections = html.match(/<section class="pp-slide[ "]/g) || [];
  const data = JSON.parse(/<script type="application\/json" id="pp-data">(.*?)<\/script>/s.exec(html)[1]);
  return { sections: sections.length, data };
};
const rec = (n) => ({ html: `<section class="pp-slide" id="s${n}">${n}</section>`, player: { index: n, hidden: false, notes: `n${n}` } });
const base = { css: '', deck: { width: 1280, height: 720 }, playerSource: '/*p*/' };

describe('assembleDeck', () => {
  it('N slides in -> N sections and N player entries, same order', () => {
    const slides = [3, 1, 2, 0].map(rec);
    const { sections, data } = parse(assembleDeck({ ...base, slides }));
    expect(sections).toBe(4);
    expect(data.slides.map((s) => s.index)).toEqual([3, 1, 2, 0]);
    const html = assembleDeck({ ...base, slides });
    const ids = [...html.matchAll(/id="s(\d)"/g)].map((m) => +m[1]);
    expect(ids).toEqual([3, 1, 2, 0]);
  });
  it('handles zero slides', () => {
    expect(parse(assembleDeck({ ...base, slides: [] })).data.slides).toEqual([]);
  });
  it('escapes the title and "<" inside player data', () => {
    const slides = [{ html: '<section class="pp-slide"></section>', player: { notes: '</script><b>' } }];
    const html = assembleDeck({ ...base, slides, title: 'a<b>&' });
    expect(html).toContain('<title>a&lt;b&gt;&amp;</title>');
    expect(html).not.toContain('</script><b>');
    expect(parse(html).data.slides[0].notes).toBe('</script><b>');
  });
  it('rejects mismatched slides and player data', () => {
    expect(() => toSlideRecords({ slides: ['a'], css: '', data: { slides: [] } })).toThrow();
  });
});

describe('assembler vs library output (corpus)', () => {
  for (const f of small) {
    it(`${f}: byte-identical to convert()`, () => {
      const bytes = new Uint8Array(readFileSync(`corpus/${f}`));
      const ref = convert(bytes, { mode: 'deck' });
      const pres = loadPresentation(bytes, {});
      const r = renderSlides(pres, {});
      const { slides, css, deck } = toSlideRecords(r);
      const html = assembleDeck({ slides, css, deck, playerSource: PLAYER_SOURCE, title: pres.props.title || 'Presentation' });
      expect(html).toBe(ref.html);
      expect(parse(html).sections).toBe(pres.slides.length);
    });
  }
});
