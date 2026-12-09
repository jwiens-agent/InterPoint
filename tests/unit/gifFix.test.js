import { describe, it, expect } from 'vitest';
import { unfreezeGifs } from '../../src/gifFix.js';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const pic = (extra = '', id = 'pp-b1') =>
  `<svg class="pp-geom"><defs><pattern id="${id}" patternUnits="userSpaceOnUse" x="0" y="0" width="10" height="20">` +
  `<image href="${GIF}" x="0" y="0" width="10" height="20" preserveAspectRatio="none"/></pattern></defs>` +
  `<g><path d="M0 0L10 0L10 20L0 20Z" fill="url(#${id})" stroke="none"${extra}/></g></svg>`;

describe('unfreezeGifs', () => {
  it('replaces a GIF pattern fill with an image clipped to the same path', () => {
    const out = unfreezeGifs(pic());
    expect(out).not.toContain('<pattern');
    expect(out).not.toContain('url(#pp-b1)');
    expect(out).toContain('<clipPath id="pp-b1-c1"><path d="M0 0L10 0L10 20L0 20Z"/></clipPath>');
    expect(out).toContain(`<image href="${GIF}" x="0" y="0" width="10" height="20" preserveAspectRatio="none" clip-path="url(#pp-b1-c1)"/>`);
    // the original path stays (for strokes) but no longer paints a fill
    expect(out).toContain('<path d="M0 0L10 0L10 20L0 20Z" fill="none" stroke="none"/>');
  });
  it('keeps the shape transform and carries fill-rule to the clip', () => {
    const out = unfreezeGifs(pic(' transform="rotate(5)" fill-rule="evenodd"'));
    expect(out).toContain('<g transform="rotate(5)"><clipPath');
    expect(out).toContain('clip-rule="evenodd"');
  });
  it('is untouched when there is no GIF, or the shape is not the expected one', () => {
    const png = pic().replace(/gif/g, 'png');
    expect(unfreezeGifs(png)).toBe(png);
    const odd = pic(' opacity="0.5"'); // unknown attribute: leave the pattern alone
    expect(unfreezeGifs(odd)).toBe(odd);
    const tiled = pic().replace('width="10" height="20" preserveAspectRatio', 'width="5" height="20" preserveAspectRatio');
    expect(unfreezeGifs(tiled)).toBe(tiled);
  });
  it('keeps the pattern when something other than a path uses it', () => {
    const other = pic() + '<rect fill="url(#pp-b1)"/>';
    expect(unfreezeGifs(other)).toBe(other);
  });
  it('handles several GIFs on one slide independently', () => {
    const out = unfreezeGifs(pic('', 'a') + pic('', 'b'));
    expect(out).not.toContain('<pattern');
    expect(out).toContain('id="a-c1"');
    expect(out).toContain('id="b-c1"');
  });
});

describe('unfreezeGifs with GIF placeholders (opt-in, T9)', () => {
  const ID = '0b9c7a1e-3d4f-4a5b-8c6d-7e8f9a0b1c2d';
  const OTHER = '1b9c7a1e-3d4f-4a5b-8c6d-7e8f9a0b1c2d';
  const ph = (id = ID) => pic().replace(GIF, `ipmedia:${id}`);
  it('rewrites a placeholder that is listed as a GIF, like the data: form', () => {
    const out = unfreezeGifs(ph(), { gifMediaIds: new Set([ID]) });
    expect(out).not.toContain('<pattern');
    expect(out).toBe(unfreezeGifs(pic()).replace(GIF, `ipmedia:${ID}`));
  });
  it('leaves placeholders alone without the option, with an empty set, or for non-GIF ids', () => {
    expect(unfreezeGifs(ph())).toBe(ph());
    expect(unfreezeGifs(ph(), { gifMediaIds: new Set() })).toBe(ph());
    expect(unfreezeGifs(ph(), { gifMediaIds: new Set([OTHER]) })).toBe(ph());
  });
  it('still rewrites data: GIFs when the option is given', () => {
    expect(unfreezeGifs(pic(), { gifMediaIds: new Set([ID]) })).toBe(unfreezeGifs(pic()));
  });
});
