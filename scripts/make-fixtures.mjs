// Builds corpus/fixture-media.pptx: a small synthetic deck that gives CI speaker notes, an animated
// GIF, audio, a hidden slide and a library diagnostic, without the private IES deck (PLAN T4, D6).
// Uses the vendored test builder (vendor/PPTX2HTML/test/fixtures/lib.mjs), which is not modified.
// Deterministic: no timestamps, no randomness, so two runs give byte-identical files.
//   npm run fixtures
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Deck, label, textBox, picture, px, png, wav } from '../vendor/PPTX2HTML/test/fixtures/lib.mjs';

const OUT = fileURLToPath(new URL('../corpus/fixture-media.pptx', import.meta.url));
const REL_IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';

/** LZW-compress palette indexes the way GIF wants (variable-width codes, LSB first). */
function lzw(indexes, minCode) {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  const bytes = [];
  let acc = 0;
  let nbits = 0;
  const put = (code, width) => {
    acc |= code << nbits;
    nbits += width;
    while (nbits >= 8) {
      bytes.push(acc & 255);
      acc >>>= 8;
      nbits -= 8;
    }
  };
  let dict = new Map();
  let next = eoi + 1;
  let width = minCode + 1;
  put(clear, width);
  let cur = indexes[0];
  for (let i = 1; i < indexes.length; i++) {
    const k = indexes[i];
    const key = cur * 4096 + k;
    if (dict.has(key)) {
      cur = dict.get(key);
      continue;
    }
    put(cur, width);
    if (next < 4096) {
      dict.set(key, next++);
      if (next - 1 === 1 << width) width++;
    } else {
      put(clear, width);
      dict = new Map();
      next = eoi + 1;
      width = minCode + 1;
    }
    cur = k;
  }
  put(cur, width);
  put(eoi, width);
  if (nbits) bytes.push(acc & 255);
  return bytes;
}

/** Animated GIF89a: each frame is one flat colour. delay is in centiseconds; loops forever. */
export function gif(w, h, colours, delay = 10) {
  const out = [...Buffer.from('GIF89a'), w & 255, w >> 8, h & 255, h >> 8, 0xf1, 0, 0]; // 4-entry global palette
  const pal = [...colours, [0, 0, 0], [0, 0, 0], [0, 0, 0]].slice(0, 4);
  for (const c of pal) out.push(...c);
  out.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0); // loop forever
  colours.forEach((_, i) => {
    out.push(0x21, 0xf9, 4, 0, delay & 255, delay >> 8, 0, 0); // graphic control: delay, no transparency
    out.push(0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0, 2); // image descriptor, min code size 2
    const data = lzw(new Array(w * h).fill(i), 2);
    for (let p = 0; p < data.length; p += 255) {
      const chunk = data.slice(p, p + 255);
      out.push(chunk.length, ...chunk);
    }
    out.push(0);
  });
  out.push(0x3b);
  return Buffer.from(out);
}

export function buildFixtureDeck() {
  const deck = new Deck({ title: 'InterPoint media fixture' }); // 16:9 (1280 x 720)

  // 1. title slide with notes
  const s1 = deck.slide({ layout: 'blank', notes: 'Fixture notes for slide 1: welcome and agenda.' });
  label(s1, 'InterPoint media fixture', { sz: 4000 });
  s1.add(textBox({ id: s1.id(), name: 'Subtitle', x: 20, y: 80, w: 1000, h: 40, text: 'Synthetic deck: notes, GIF, audio, hidden slide' }));

  // 2. stretched animated GIF (2 frames, 10 cs each, looping) with notes
  const s2 = deck.slide({ layout: 'blank', notes: 'Fixture notes for slide 2: the picture is an animated GIF.' });
  label(s2, 'Animated GIF');
  const g = s2.image(
    gif(16, 9, [[220, 40, 40], [40, 80, 220]], 10),
    'gif',
  );
  s2.add(picture({ id: s2.id(), name: 'Animated GIF', rid: g, x: 240, y: 120, w: 800, h: 450, descr: 'Alternates red and blue' }));

  // 3. PNG picture, no notes
  const s3 = deck.slide({ layout: 'blank' });
  label(s3, 'PNG picture');
  const p = s3.image(png(16, 9, (x, y) => [x * 16, y * 28, 128]), 'png');
  s3.add(picture({ id: s3.id(), name: 'PNG', rid: p, x: 240, y: 120, w: 800, h: 450 }));

  // 4. audio clip
  const s4 = deck.slide({ layout: 'blank' });
  label(s4, 'Audio');
  const a = s4.mediaFile(wav(), 'wav', 'audio');
  const icon = s4.image(png(64, 64, (x, y) => (Math.hypot(x - 32, y - 32) < 28 ? [68, 114, 196] : [255, 255, 255, 0])), 'png');
  s4.add(
    `<p:pic><p:nvPicPr><p:cNvPr id="${s4.id()}" name="audio.wav"><a:hlinkClick r:id="" action="ppaction://media"/></p:cNvPr><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr><a:audioFile r:link="${a.link}"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE67E2D6D2C}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="${a.embed}"/></p:ext></p:extLst></p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="${icon}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${px(100)}" y="${px(200)}"/><a:ext cx="${px(120)}" cy="${px(120)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
  );

  // 5. hidden slide
  const s5 = deck.slide({ layout: 'blank', hidden: true });
  label(s5, 'Hidden slide (not shown in the show)');

  // 6. diagnostic: a picture whose image part does not exist in the package
  const s6 = deck.slide({ layout: 'blank' });
  label(s6, 'Missing image part (library diagnostic)');
  const bad = s6.rel(REL_IMAGE, '../media/missing.png');
  s6.add(picture({ id: s6.id(), name: 'Missing image', rid: bad, x: 240, y: 120, w: 400, h: 300 }));

  return deck.build();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(dirname(OUT), { recursive: true });
  const bytes = buildFixtureDeck();
  writeFileSync(OUT, bytes);
  console.log(`wrote ${OUT} (${bytes.length} bytes)`);
}
