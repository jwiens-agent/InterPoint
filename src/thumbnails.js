// Thumbnail sidebar. Each thumbnail is its own sandboxed iframe holding a one-slide document
// (rendered by the player in list mode, so text layout matches the stage). Converted slide HTML is
// never put into the app's own DOM, which keeps the Phase 1 sandbox guarantee.
import { assembleDeck } from './assembler.js';
import { mountDoc } from './frame.js';

export const THUMB_WIDTH = 160; // px, CSS width of a thumbnail

const THUMB_CSS = `
html,body{margin:0;overflow:hidden;background:transparent}
.pp-list .pp-slide{margin:0!important;box-shadow:none!important}
`;

/** One-slide, list-mode document for a thumbnail or the presenter view. Pure: no DOM needed. */
export function thumbnailDoc({ record, css, deck, playerSource, title = '' }) {
  return assembleDeck({
    slides: [record],
    css,
    deck,
    playerSource,
    title,
    mode: 'list',
    extraCss: THUMB_CSS,
  });
}

/**
 * @param {HTMLElement} list container (an <ol>) that receives one <li> per slide
 * @param {{onSelect: (pos: number) => void}} opts
 */
export function createSidebar(list, { onSelect }) {
  let observer = null;
  let items = [];
  let docFor = null; // (pos) => {html, media} of the one-slide document (see slideDocs.js)

  function clear() {
    observer?.disconnect();
    observer = null;
    items = [];
    docFor = null;
    list.replaceChildren();
  }

  function fill(li, pos, width, height) {
    if (li.querySelector('iframe')) return;
    const iframe = document.createElement('iframe');
    iframe.title = `Slide ${pos + 1} preview`;
    iframe.tabIndex = -1;
    iframe.setAttribute('aria-hidden', 'true');
    // Scripts are needed for the player's layout pass; the opaque origin keeps deck code away from the app.
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.cssText = `width:${width}px;height:${height}px;border:0;pointer-events:none;transform:scale(${THUMB_WIDTH / width});transform-origin:0 0;position:absolute;left:0;top:0`;
    li.querySelector('.thumb-frame').append(iframe);
    const { html, media } = docFor(pos);
    // Loaded = the one-slide document (not just the loader) has finished loading.
    mountDoc(iframe, { html, media, onReady: () => (li.dataset.loaded = '1') });
  }

  return {
    /**
     * @param {object} p
     * @param {{title: string}[]} p.slides presentation-order slide descriptors (titles)
     * @param {number} p.width native slide width
     * @param {number} p.height native slide height
     * @param {(pos: number) => {html: string, media: Map<string, Blob>}} p.doc one-slide document at a position
     */
    load({ slides, width, height, doc }) {
      clear();
      docFor = doc;
      const frameH = Math.round((THUMB_WIDTH * height) / width);
      observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            observer.unobserve(e.target);
            fill(e.target, Number(e.target.dataset.pos), width, height);
          }
        },
        { root: list.closest('#sidebar') || null, rootMargin: '300px 0px' },
      );
      items = slides.map((s, pos) => {
        const li = document.createElement('li');
        li.className = 'thumb';
        li.dataset.pos = String(pos);
        li.tabIndex = 0;
        li.setAttribute('role', 'button');
        li.setAttribute('aria-label', `Go to slide ${pos + 1}: ${s.title}`);
        const frame = document.createElement('div');
        frame.className = 'thumb-frame';
        frame.style.cssText = `position:relative;width:${THUMB_WIDTH}px;height:${frameH}px;overflow:hidden;background:#fff`;
        const num = document.createElement('span');
        num.className = 'thumb-num';
        num.textContent = String(pos + 1);
        li.append(frame, num);
        li.addEventListener('click', () => onSelect(pos));
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(pos);
          }
        });
        list.append(li);
        return li;
      });
    },
    /**
     * Begin loading thumbnails (lazily, as they scroll into view). Kept separate from load() so the
     * caller can let the main deck finish loading first: on huge decks the thumbnails would
     * otherwise compete with it.
     */
    start() {
      for (const li of items) if (!li.querySelector('iframe')) observer?.observe(li);
    },
    /** Highlight the thumbnail at `pos` and keep it in view. */
    setCurrent(pos) {
      items.forEach((li, i) => {
        li.classList.toggle('current', i === pos);
        if (i === pos) li.setAttribute('aria-current', 'true');
        else li.removeAttribute('aria-current');
      });
      items[pos]?.scrollIntoView({ block: 'nearest' });
    },
    clear,
  };
}
