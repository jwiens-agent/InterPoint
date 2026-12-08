import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { unfreezeGifs } from '../../src/gifFix.js';
import { buildFixtureDeck, gif } from '../../scripts/make-fixtures.mjs';

const FILE = 'corpus/fixture-media.pptx';
const load = (bytes) => {
  const pres = loadPresentation(new Uint8Array(bytes), {});
  return { pres, ...renderSlides(pres, {}) };
};
const deck = load(readFileSync(FILE));

describe('fixture-media.pptx', () => {
  it('has 6 slides, exactly 1 hidden', () => {
    expect(deck.slides).toHaveLength(6);
    expect(deck.data.slides.filter((s) => s.hidden)).toHaveLength(1);
    expect(deck.data.slides[4].hidden).toBe(true);
  });
  it('has notes on slides 1 and 2 and none on slide 3', () => {
    const notes = deck.data.slides.map((s) => s.notes || '');
    expect(notes.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    expect(notes[0]).toContain('slide 1');
    expect(notes[1]).toContain('slide 2');
    expect(notes[2]).toBe('');
  });
  it('is 16:9', () => {
    expect(deck.data.width / deck.data.height).toBeCloseTo(16 / 9, 3);
  });
  it('paints the GIF as a pattern fill and unfreezeGifs rewrites it', () => {
    const html = deck.slides[1];
    expect(html).toContain('<pattern');
    expect(html).toContain('data:image/gif;base64,');
    const fixed = unfreezeGifs(html);
    expect(fixed).not.toBe(html);
    expect(fixed).not.toContain('<pattern');
    expect(fixed).toContain('clip-path=');
    expect(fixed).toContain('data:image/gif;base64,');
  });
  it('the GIF has at least 2 frames of different colour, delay <= 20 cs, and loops', () => {
    const b = Buffer.from(/data:image\/gif;base64,([A-Za-z0-9+/=]+)/.exec(deck.slides[1])[1], 'base64');
    expect(b.subarray(0, 6).toString()).toBe('GIF89a');
    const delays = [];
    for (let i = 0; i < b.length - 7; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4) delays.push(b.readUInt16LE(i + 4));
    expect(delays.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...delays)).toBeLessThanOrEqual(20);
    expect(b.includes(Buffer.from('NETSCAPE2.0'))).toBe(true);
    const frames = [];
    for (let i = 0; i < b.length; i++) if (b[i] === 0x2c) frames.push(i);
    expect(frames.length).toBeGreaterThanOrEqual(2);
    const pal = b.subarray(13, 13 + 12);
    expect(pal.subarray(0, 3).equals(pal.subarray(3, 6))).toBe(false);
  });
  it('ends with the GIF trailer byte', () => {
    const b = gif(16, 9, [[1, 2, 3], [4, 5, 6]]);
    expect(b[b.length - 1]).toBe(0x3b);
  });
  it('renders an audio element', () => {
    expect(deck.slides[3]).toMatch(/<audio [^>]*src="data:audio\/wav/);
  });
  it('produces a library diagnostic (picture with a missing image part)', () => {
    expect(deck.pres.diagnostics.list().some((d) => /not found/.test(d.message))).toBe(true);
  });
  it('is under 200 KB', () => {
    expect(statSync(FILE).size).toBeLessThan(200 * 1024);
  });
  it('generator is deterministic and matches the committed deck', () => {
    const a = buildFixtureDeck();
    const b = buildFixtureDeck();
    expect(a.equals(b)).toBe(true);
    expect(a.equals(readFileSync(FILE))).toBe(true);
  });
});
