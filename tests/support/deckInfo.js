// What the specs need to know about a deck, computed ONCE per Node process (PLAN T6, memory).
// Rendering the 82 MB IES deck in Node costs hundreds of MB; the specs used to do it a dozen times, some of it
// while the browser held the same deck, and together with Firefox's ~2 GB for that deck it pushed a 3 GB
// machine into the OOM killer ("Page crashed"). Now one render per deck, results kept, the heavy HTML dropped.
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPresentation, renderSlides } from '../../vendor/PPTX2HTML/src/index.js';

const cache = (globalThis.__interpointDeckInfo ||= new Map()); // global: spec files may load this module separately

/**
 * @returns {{visible: number, gifSlides: number[], notes: string[], title: string|undefined}}
 *   visible: slides the player shows (hidden ones excluded); gifSlides: 0-based positions among them that carry
 *   a GIF; notes: speaker notes per visible slide ('' when none); title: the presentation's own title.
 */
export function deckInfo(path) {
  if (!cache.has(path)) cache.set(path, fromDisk(path) ?? compute(path));
  return cache.get(path);
}

// Playwright loads every spec file in the runner AND again in each worker; parsing the 82 MB deck once per process
// is what filled a 3 GB machine. The small result is kept on disk, keyed by path, size and mtime.
function diskFile(path) {
  const st = statSync(path);
  const key = createHash('sha1').update(`${path}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16);
  return join(tmpdir(), `interpoint-deckinfo-${key}.json`);
}
function fromDisk(path) {
  try {
    return JSON.parse(readFileSync(diskFile(path), 'utf8'));
  } catch {
    return null;
  }
}

function compute(path) {
  const pres = loadPresentation(new Uint8Array(readFileSync(path)), {});
  const { slides, data } = renderSlides(pres, {});
  const shown = data.slides.map((s, i) => i).filter((i) => !data.slides[i].hidden);
  const info = {
    visible: shown.length,
    gifSlides: shown.map((i, k) => (slides[i].includes('data:image/gif') ? k : -1)).filter((k) => k >= 0),
    notes: shown.map((i) => data.slides[i].notes || ''),
    title: pres.props?.title,
  };
  try {
    writeFileSync(diskFile(path), JSON.stringify(info));
  } catch {
    /* a missing cache only costs time */
  }
  return info;
}
