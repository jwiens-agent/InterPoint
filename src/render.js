// Pure (no DOM, no worker globals) slide rendering used by the conversion worker and by unit tests.
//   media 'inline'   (default) -> exactly the Phase 2 output: media are data: URIs inside the HTML/CSS
//   media 'separate'           -> media become `ipmedia:<uuid>` placeholders plus a media list (PLAN §3.3, D10)
import { loadPresentation, renderSlides } from '../vendor/PPTX2HTML/src/index.js';
import { toWebImage } from '../vendor/PPTX2HTML/src/util/webimage.js';
import { unfreezeGifs } from './gifFix.js';
import { newId } from './store/ids.js';

export const PLACEHOLDER = 'ipmedia:';
const PLACEHOLDER_RE = /ipmedia:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/gi;

/** Distinct media ids referenced by a string, in order of first use. */
function idsIn(text) {
  const out = [];
  for (const m of text.matchAll(PLACEHOLDER_RE)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/**
 * @param {Uint8Array} bytes the .pptx
 * @param {object} [options] library options plus `media: 'inline' | 'separate'`
 * @returns {{
 *   slides: string[], css: string, data: object, title: string, diagnostics: object[], slideCount: number,
 *   media?: {id: string, mime: string, bytes: Uint8Array}[],   // 'separate' only
 *   mediaIds?: string[][],   // 'separate': per slide (same order as slides): ids used by its HTML or its player entry
 *   cssMediaIds?: string[],  // 'separate': ids the shared CSS references (may also be used by slides)
 * }}
 */
export function renderDeck(bytes, { media = 'inline', ...options } = {}) {
  if (media !== 'inline' && media !== 'separate') throw new Error(`Unknown media mode: ${media}`);
  const separate = media === 'separate';
  const collected = new Map(); // library media id -> {id, mime, bytes}
  const gifIds = new Set();
  if (separate) {
    const own = options;
    options = {
      ...own,
      mediaUrl(m, table) {
        let data = table.bytes(m.id);
        if (!data) return ''; // library falls back to its default, which is an empty url for missing bytes
        let mime = m.mime;
        if (own.convertMetafiles !== false) {
          const web = toWebImage(data, mime); // D11: the library skips its own conversion when we return a URL
          if (web) ({ bytes: data, mime } = web);
        }
        const id = newId();
        collected.set(m.id, { id, mime, bytes: data });
        if (mime === 'image/gif') gifIds.add(id);
        return PLACEHOLDER + id;
      },
    };
  }
  const pres = loadPresentation(bytes, options);
  const rendered = renderSlides(pres, options);
  const { css, data } = rendered;
  const fix = separate ? (html) => unfreezeGifs(html, { gifMediaIds: gifIds }) : (html) => unfreezeGifs(html);
  const slides = rendered.slides.map(fix); // Chrome would freeze GIFs in the sandboxed iframe
  const result = {
    slides, css, data,
    title: pres.props?.title || '',
    diagnostics: pres.diagnostics.list(),
    slideCount: pres.slides.length,
  };
  if (separate) {
    result.media = [...collected.values()];
    result.mediaIds = slides.map((html, i) => idsIn(html + JSON.stringify(data.slides?.[i] ?? {})));
    result.cssMediaIds = idsIn(css);
  }
  return result;
}
