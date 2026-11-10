import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { createDeck, parseSlideHash, slideHash } from '../../src/deck.js';

const data = {
  slides: [
    { name: 'Intro', notes: 'say hi' },
    { name: '', notes: null, hidden: true },
    { name: '', notes: null },
    { notes: 'last' },
  ],
};

describe('createDeck', () => {
  it('excludes hidden slides and counts the rest', () => {
    const d = createDeck(data);
    expect(d.total).toBe(3);
    expect(d.slides.map((s) => s.raw)).toEqual([0, 2, 3]);
  });
  it('titles fall back to the position number', () => {
    const d = createDeck(data);
    expect([d.title(0), d.title(1), d.title(2), d.title(9)]).toEqual(['Intro', 'Slide 2', 'Slide 3', '']);
  });
  it('notes are per position, empty when missing or out of range', () => {
    const d = createDeck(data);
    expect([d.notes(0), d.notes(1), d.notes(2), d.notes(9)]).toEqual(['say hi', '', 'last', '']);
  });
  it('handles an empty deck', () => {
    expect(createDeck({ slides: [] }).total).toBe(0);
  });
  it('matches the library: total equals non-hidden slide count for a real deck', () => {
    const pres = loadPresentation(new Uint8Array(readFileSync('corpus/objects.pptx')), {});
    const r = renderSlides(pres, {});
    expect(createDeck(r.data).total).toBe(r.data.slides.filter((s) => !s.hidden).length);
    expect(createDeck(r.data).total).toBeLessThan(pres.slides.length); // objects.pptx has a hidden slide
  });
});

describe('slide hash', () => {
  it('parses valid hashes to 0-based positions', () => {
    expect(parseSlideHash('#slide-1', 5)).toBe(0);
    expect(parseSlideHash('#slide-5', 5)).toBe(4);
  });
  it('rejects invalid, zero, out-of-range and junk', () => {
    for (const h of ['', null, '#slide-0', '#slide-6', '#slide-x', '#slide-2x', '#other', 'slide-2']) {
      expect(parseSlideHash(h, 5)).toBeNull();
    }
  });
  it('round-trips', () => {
    expect(parseSlideHash(slideHash(3), 10)).toBe(3);
  });
});
