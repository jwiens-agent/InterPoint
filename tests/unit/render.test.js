import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';
import { toWebImage } from '../../vendor/PPTX2HTML/src/util/webimage.js';
import { Deck, label, picture, png, emf, wmf } from '../../vendor/PPTX2HTML/test/fixtures/lib.mjs';
import { unfreezeGifs } from '../../src/gifFix.js';
import { renderDeck } from '../../src/render.js';
import { isId } from '../../src/store/ids.js';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const decks = readdirSync('corpus').filter((f) => f.endsWith('.pptx')).sort();
const load = (f) => new Uint8Array(readFileSync(`corpus/${f}`));

/** Today's worker output (before T9), kept here as the reference for AC1. */
function legacyRender(bytes) {
  const pres = loadPresentation(bytes, {});
  const rendered = renderSlides(pres, {});
  const { css, data } = rendered;
  return {
    slides: rendered.slides.map(unfreezeGifs), css, data,
    title: pres.props?.title || '',
    diagnostics: pres.diagnostics.list(),
    slideCount: pres.slides.length,
  };
}

/** Every `data:<mime>;base64,...` payload in a string as `mime:sha256` keys. */
function dataUris(text) {
  const out = new Set();
  for (const m of text.matchAll(/data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)/gi)) out.add(`${m[1]}:${sha(Buffer.from(m[2], 'base64'))}`);
  return out;
}

const PLACEHOLDER = /ipmedia:([0-9a-f-]{36})/g;
const ids = (text) => [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);

function builtDeck(add) {
  const deck = new Deck({ title: 'T9' });
  add(deck);
  return new Uint8Array(deck.build());
}

describe('renderDeck inline (AC1)', () => {
  it('has a corpus to test', () => expect(decks.length).toBeGreaterThanOrEqual(6));
  for (const f of decks) {
    it(`${f}: identical to the pre-T9 worker output`, () => {
      const old = legacyRender(load(f));
      const now = renderDeck(load(f));
      expect(now).toEqual(old);
      expect(JSON.stringify(now)).toBe(JSON.stringify(old));
      expect(now.media).toBeUndefined();
      expect(renderDeck(load(f), { media: 'inline' })).toEqual(old);
    });
  }
  it('rejects an unknown media mode', () => {
    expect(() => renderDeck(load(decks[0]), { media: 'bogus' })).toThrow(/Unknown media mode/);
  });
});

describe('renderDeck separate (AC2)', () => {
  for (const f of decks) {
    it(`${f}: placeholders, media list and bytes`, () => {
      const inline = renderDeck(load(f));
      const r = renderDeck(load(f), { media: 'separate' });
      expect(r.slides).toHaveLength(inline.slides.length);
      expect(r.mediaIds).toHaveLength(r.slides.length);
      // no embedded media left in the slides or the player data. The only data: URIs that stay are the library's
      // generated 8x8 hatch-pattern fills (`data:image/svg+xml,` URL-encoded, not base64, no media part behind them).
      const noHatch = (t) => t.replace(/data:image\/svg\+xml,[^'")]*/g, '');
      for (const s of r.slides) expect(noHatch(s)).not.toMatch(/data:(image|video|audio)\//);
      expect(noHatch(JSON.stringify(r.data))).not.toMatch(/data:(image|video|audio)\//);
      // placeholders and the media list match one to one
      const listed = r.media.map((m) => m.id);
      expect(new Set(listed).size).toBe(listed.length);
      for (const id of listed) expect(isId(id)).toBe(true);
      const used = new Set([...r.slides.flatMap(ids), ...ids(JSON.stringify(r.data)), ...ids(r.css)]);
      expect(used).toEqual(new Set(listed));
      r.slides.forEach((html, i) => {
        const want = new Set([...ids(html), ...ids(JSON.stringify(r.data.slides[i]))]);
        expect(new Set(r.mediaIds[i])).toEqual(want);
      });
      expect(new Set(r.cssMediaIds)).toEqual(new Set(ids(r.css)));
      // bytes: the media list holds what the inline output embeds (after toWebImage)
      const got = new Set(r.media.map((m) => `${m.mime}:${sha(m.bytes)}`));
      const embedded = dataUris(inline.slides.join('') + JSON.stringify(inline.data) + inline.css);
      for (const key of got) expect(embedded.has(key)).toBe(true);
      for (const key of embedded) {
        if (/^(image|video|audio)\//.test(key)) expect(got.has(key)).toBe(true); // fonts may stay inline in the CSS
      }
      // everything else is untouched
      expect(r.title).toBe(inline.title);
      expect(r.slideCount).toBe(inline.slideCount);
    });
  }

  it('fixture-media: the GIF slide gets the GIF rewrite with a placeholder', () => {
    const r = renderDeck(load('fixture-media.pptx'), { media: 'separate' });
    const gifs = r.media.filter((m) => m.mime === 'image/gif');
    expect(gifs).toHaveLength(1);
    const html = r.slides[1];
    expect(html).not.toContain('<pattern');
    expect(html).toContain('clip-path=');
    expect(html).toContain(`<image href="ipmedia:${gifs[0].id}"`);
    expect(r.mediaIds[1]).toEqual([gifs[0].id]);
    // the PNG slide keeps its pattern fill
    expect(r.slides[2]).toContain('<pattern');
  });

  it('fixture-media: audio is a separate media part', () => {
    const r = renderDeck(load('fixture-media.pptx'), { media: 'separate' });
    expect(r.media.some((m) => m.mime.startsWith('audio/'))).toBe(true);
  });

  it('is deterministic apart from the ids', () => {
    const strip = (r) => JSON.stringify(r).replace(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g, 'X');
    const a = renderDeck(load('fixture-media.pptx'), { media: 'separate' });
    const b = renderDeck(load('fixture-media.pptx'), { media: 'separate' });
    expect(a.media[0].id).not.toBe(b.media[0].id);
    expect(strip({ ...a, media: a.media.map((m) => m.bytes.length) })).toBe(strip({ ...b, media: b.media.map((m) => m.bytes.length) }));
  });

  it('a deck without media has an empty media list', () => {
    const bytes = builtDeck((d) => label(d.slide({ layout: 'blank' }), 'No media here'));
    const r = renderDeck(bytes, { media: 'separate' });
    expect(r.media).toEqual([]);
    expect(r.mediaIds).toEqual([[]]);
    expect(r.cssMediaIds).toEqual([]);
  });

  it('an image used on two slides becomes one media part referenced by both', () => {
    const img = png(8, 8, (x, y) => [x * 30, y * 30, 9]);
    const bytes = builtDeck((d) => {
      const part = d.media(img, 'png'); // one image part, related from both slides
      for (let n = 0; n < 2; n++) {
        const s = d.slide({ layout: 'blank' });
        const rid = s.rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', '../media/' + part);
        s.add(picture({ id: s.id(), name: 'P', rid, x: 10, y: 10, w: 100, h: 100 }));
      }
    });
    const r = renderDeck(bytes, { media: 'separate' });
    expect(r.media.filter((m) => m.mime === 'image/png')).toHaveLength(1);
    expect(r.mediaIds[0]).toHaveLength(1);
    expect(r.mediaIds[1]).toEqual(r.mediaIds[0]);
  });

  it('EMF and WMF are delivered as SVG, as toWebImage produces them', () => {
    const e = emf(1000, 750, [[39, [1, 0, 0x0050b000, 0]], [37, [1]], [43, [100, 100, 900, 650]]]);
    const w = wmf(1000, 750, [[0x020b, [0, 0]], [0x020c, [750, 1000]], [0x02fc, [0, 0x7000, 0x00c0, 0]], [0x012d, [0]], [0x041b, [650, 900, 100, 100]]]);
    const bytes = builtDeck((d) => {
      const s = d.slide({ layout: 'blank' });
      for (const [data, ext, x] of [[e, 'emf', 10], [w, 'wmf', 200]]) {
        const rid = s.image(data, ext);
        s.add(picture({ id: s.id(), name: ext, rid, x, y: 10, w: 100, h: 100 }));
      }
    });
    const inline = renderDeck(bytes);
    const r = renderDeck(bytes, { media: 'separate' });
    const svgs = r.media.filter((m) => m.mime === 'image/svg+xml');
    const expected = [toWebImage(e, 'image/x-emf'), toWebImage(w, 'image/x-wmf')].filter(Boolean);
    expect(expected).toHaveLength(2);
    expect(svgs).toHaveLength(expected.length);
    for (const x of expected) expect(svgs.some((m) => sha(m.bytes) === sha(x.bytes))).toBe(true);
    expect(r.media.some((m) => /x-(emf|wmf)/.test(m.mime))).toBe(false);
    expect(r.slides.join('')).not.toMatch(/data:image\//);
    expect(inline.slides.join('')).toMatch(/data:image\/svg\+xml/);
  });

  it('convertMetafiles: false keeps the original bytes', () => {
    const e = emf(1000, 750, [[43, [100, 100, 900, 650]]]);
    const bytes = builtDeck((d) => {
      const s = d.slide({ layout: 'blank' });
      const rid = s.image(e, 'emf');
      s.add(picture({ id: s.id(), name: 'e', rid, x: 10, y: 10, w: 100, h: 100 }));
    });
    const r = renderDeck(bytes, { media: 'separate', convertMetafiles: false });
    expect(r.media).toHaveLength(1);
    expect(r.media[0].mime).toBe('image/x-emf');
    expect(sha(r.media[0].bytes)).toBe(sha(e));
  });
});

describe('IES deck (external, optional)', () => {
  const dir = process.env.INTERPOINT_TEST_DATA;
  const file = dir && existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.pptx') && !f.startsWith('._'))[0] : null;
  if (!file) console.log('[test-data] INTERPOINT_TEST_DATA is unset or missing: skipping the external deck check');
  it.skipIf(!file)('separate output is consistent', { timeout: 120000 }, () => {
    const bytes = new Uint8Array(readFileSync(`${dir}/${file}`));
    const r = renderDeck(bytes, { media: 'separate' });
    for (const s of r.slides) expect(s).not.toMatch(/data:(image|video|audio)\//);
    const used = new Set([...r.slides.flatMap(ids), ...ids(r.css), ...ids(JSON.stringify(r.data))]);
    expect(used).toEqual(new Set(r.media.map((m) => m.id)));
  });
});
