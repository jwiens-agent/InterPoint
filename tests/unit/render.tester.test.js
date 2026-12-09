// Tester edge cases for T9 (rule A). Independent of tests/unit/render.test.js.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Deck, label, picture, png } from '../../vendor/PPTX2HTML/test/fixtures/lib.mjs';
import { renderDeck } from '../../src/render.js';
import { unfreezeGifs } from '../../src/gifFix.js';
import { isId } from '../../src/store/ids.js';

const corpus = (f) => new Uint8Array(readFileSync(`corpus/${f}`));
const built = (add) => { const d = new Deck({ title: 'T9t' }); add(d); return new Uint8Array(d.build()); };
const pngDeck = (n) => built((d) => {
  for (let i = 0; i < n; i++) {
    const s = d.slide({ layout: 'blank' });
    const rid = s.image(png(8, 8, (x, y) => [x * 20 + i, y * 20, 7]), 'png');
    s.add(picture({ id: s.id(), name: 'P', rid, x: 10, y: 10, w: 100, h: 100 }));
  }
});

async function runWorker(bytes, options) {
  const posted = [];
  globalThis.self = { postMessage: (m, t) => posted.push([m, t]) };
  await import('../../src/convert.worker.js?t=' + Math.random());
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  globalThis.self.onmessage({ data: { id: 7, kind: 'render', bytes: ab, options } });
  return posted[0];
}

describe('renderDeck separate: edge cases (tester)', () => {
  it('media ids are valid store ids, unique, and different on every call', () => {
    const b = pngDeck(3);
    const a = renderDeck(b, { media: 'separate' });
    const c = renderDeck(b, { media: 'separate' });
    expect(a.media).toHaveLength(3);
    for (const m of a.media) expect(isId(m.id)).toBe(true);
    expect(new Set(a.media.map((m) => m.id)).size).toBe(3);
    expect(a.media.some((m) => c.media.some((n) => n.id === m.id))).toBe(false);
  });

  it('every slide of a multi-image deck lists exactly its own media id, in slide order', () => {
    const r = renderDeck(pngDeck(3), { media: 'separate' });
    expect(r.mediaIds).toHaveLength(3);
    r.mediaIds.forEach((ids, i) => { expect(ids).toHaveLength(1); expect(r.slides[i]).toContain('ipmedia:' + ids[0]); });
    expect(new Set(r.mediaIds.flat()).size).toBe(3);
  });

  it('fixture-media: every referenced id (slides and css) is a known media part', () => {
    const r = renderDeck(corpus('fixture-media.pptx'), { media: 'separate' });
    const known = new Set(r.media.map((m) => m.id));
    for (const id of [...r.mediaIds.flat(), ...r.cssMediaIds]) expect(known.has(id)).toBe(true);
    for (const m of r.media) expect(m.bytes.byteLength).toBeGreaterThan(0);
  });

  it('inline result has no separate-mode fields, and inline-mode output has no placeholders', () => {
    for (const f of ['sample.pptx', 'fixture-media.pptx']) {
      const r = renderDeck(corpus(f), { media: 'inline' });
      expect(r.media).toBeUndefined(); expect(r.mediaIds).toBeUndefined(); expect(r.cssMediaIds).toBeUndefined();
      expect(JSON.stringify(r)).not.toContain('ipmedia:');
    }
  });

  it('invalid (non-pptx) bytes throw in both modes', () => {
    for (const media of ['inline', 'separate']) expect(() => renderDeck(new Uint8Array([1, 2, 3]), { media })).toThrow();
  });
});

describe('worker transfer path in separate mode (tester)', () => {
  it('posts ArrayBuffers for media and lists them as transferables', async () => {
    const [msg, transfer] = await runWorker(corpus('fixture-media.pptx'), { media: 'separate' });
    expect(msg.ok).toBe(true);
    expect(msg.media.length).toBeGreaterThan(0);
    for (const m of msg.media) {
      expect(m.bytes).toBeInstanceOf(ArrayBuffer);
      expect(transfer).toContain(m.bytes);
      expect(isId(m.id)).toBe(true);
    }
    expect(new Set(transfer).size).toBe(transfer.length);
    expect(JSON.stringify(msg.slides)).not.toMatch(/data:(image|video|audio)\//);
  });

  it('inline mode posts no media and an empty transfer list', async () => {
    const [msg, transfer] = await runWorker(corpus('sample.pptx'), undefined);
    expect(msg.ok).toBe(true);
    expect(msg.media).toBeUndefined();
    expect(transfer).toEqual([]);
  });

  it('a bad media mode is reported as an error message, not thrown', async () => {
    const [msg] = await runWorker(corpus('sample.pptx'), { media: 'bogus' });
    expect(msg.ok).toBe(false);
    expect(msg.error).toMatch(/Unknown media mode/);
  });
});

describe('gifFix opt-in (tester)', () => {
  const ID = '123e4567-e89b-42d3-a456-426614174000';
  const pat = (href) =>
    `<svg><defs><pattern id="p" patternUnits="userSpaceOnUse" x="0" y="0" width="10" height="20"><image href="${href}" x="0" y="0" width="10" height="20" preserveAspectRatio="none"/></pattern></defs><g><path d="M0 0L10 0L10 20L0 20Z" fill="url(#p)" stroke="none"/></g></svg>`;
  it('placeholder not in gifMediaIds is left alone; default call ignores placeholders', () => {
    const html = pat('ipmedia:' + ID);
    expect(unfreezeGifs(html)).toBe(html);
    expect(unfreezeGifs(html, { gifMediaIds: new Set() })).toBe(html);
    expect(unfreezeGifs(html, { gifMediaIds: new Set(['other']) })).toBe(html);
  });
  it('placeholder in gifMediaIds is rewritten like a data URI GIF', () => {
    const out = unfreezeGifs(pat('ipmedia:' + ID), { gifMediaIds: new Set([ID]) });
    expect(out).not.toContain('<pattern');
    expect(out).toContain('<clipPath');
    expect(out).toContain(`href="ipmedia:${ID}"`);
  });
  it('data:image/gif is still rewritten when gifMediaIds is passed', () => {
    const out = unfreezeGifs(pat('data:image/gif;base64,R0lGODlhAQABAAAAACw='), { gifMediaIds: new Set([ID]) });
    expect(out).not.toContain('<pattern');
  });
});
