// IndexedDB backend using `idb`. Nothing outside src/store/ may import this.
import { openDB } from 'idb';
import { newId } from './ids.js';
import {
  StoreError,
  validateImport,
  validateTitle,
  buildStylesheet,
  buildMedia,
  buildSlide,
  buildDeck,
  computeBytes,
} from './schema.js';

const DB_NAME = 'interpoint';
const DB_VERSION = 1;

export async function openIdbStore({ name = DB_NAME, beforeWrite } = {}) {
  const db = await openDB(name, DB_VERSION, {
    upgrade(d) {
      d.createObjectStore('decks', { keyPath: 'id' });
      d.createObjectStore('slides', { keyPath: 'id' }).createIndex('deckId', 'deckId');
      d.createObjectStore('stylesheets', { keyPath: 'id' });
      d.createObjectStore('media', { keyPath: 'id' });
    },
  });
  const hook = beforeWrite ?? (() => {});

  // Run `fn(tx)` in a read-write transaction; any throw aborts it, so nothing partial is kept.
  async function write(stores, fn) {
    const tx = db.transaction(stores, 'readwrite');
    const put = (storeName, record) => {
      hook(storeName); // may throw (simulated quota error)
      return tx.objectStore(storeName).put(record);
    };
    try {
      const result = await fn(tx, put);
      await tx.done;
      return result;
    } catch (err) {
      try {
        tx.abort();
      } catch {
        /* already finished or aborted */
      }
      await tx.done.catch(() => {});
      throw err;
    }
  }

  return {
    async saveImport(r) {
      validateImport(r);
      const importId = newId();
      const deckId = newId();
      const sheet = buildStylesheet(r.css);
      const media = (r.media ?? []).map(buildMedia);
      const mediaById = new Map(media.map((m) => [m.id, m]));
      const slides = r.slides.map((s, i) =>
        buildSlide(s, {
          deckId,
          cssId: sheet.id,
          importId,
          fileName: r.fileName,
          index: i,
          stage: r.stage,
        }),
      );
      return write(['decks', 'slides', 'stylesheets', 'media'], async (tx, put) => {
        const mediaStore = tx.objectStore('media');
        // sizes of every medium the deck references (new ones or ones already stored)
        const sizes = new Map();
        for (const s of slides) {
          for (const id of s.mediaIds) {
            if (sizes.has(id)) continue;
            const known = mediaById.get(id) ?? (await mediaStore.get(id));
            if (!known) throw new StoreError('INVALID', `slide references unknown media ${id}`);
            sizes.set(id, known.size);
          }
        }
        const deck = buildDeck({
          id: deckId,
          title: (r.title ?? '').trim() || r.fileName.replace(/\.pptx$/i, '') || 'Untitled',
          stage: r.stage,
          slideIds: slides.map((s) => s.id),
          bytes: computeBytes({ slides, mediaSizes: sizes.values(), css: r.css }),
          now: Date.now(),
        });
        // never store what no slide references, so no record can be orphaned (G3.3)
        if (slides.length) await put('stylesheets', sheet);
        for (const m of media) if (sizes.has(m.id)) await put('media', m);
        for (const s of slides) await put('slides', s);
        await put('decks', deck);
        return deck;
      });
    },

    async listDecks() {
      const decks = await db.getAll('decks');
      return decks.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));
    },

    async getDeck(id) {
      const tx = db.transaction(['decks', 'slides', 'stylesheets']);
      const deck = await tx.objectStore('decks').get(id);
      if (!deck) return null;
      const bySlideId = new Map(
        (await tx.objectStore('slides').index('deckId').getAll(id)).map((s) => [s.id, s]),
      );
      const slides = deck.slideIds.map((sid) => bySlideId.get(sid)).filter(Boolean);
      const cssIds = [...new Set(slides.map((s) => s.cssId))];
      const stylesheets = (
        await Promise.all(cssIds.map((c) => tx.objectStore('stylesheets').get(c)))
      ).filter(Boolean);
      await tx.done;
      return { deck, slides, stylesheets };
    },

    async getMedia(ids) {
      const tx = db.transaction('media');
      const out = new Map();
      await Promise.all(
        [...new Set(ids)].map(async (id) => {
          const rec = await tx.store.get(id);
          if (rec) out.set(id, rec.blob);
        }),
      );
      await tx.done;
      return out;
    },

    async renameDeck(id, title) {
      const clean = validateTitle(title);
      return write(['decks'], async (tx, put) => {
        const deck = await tx.objectStore('decks').get(id);
        if (!deck) throw new StoreError('NOT_FOUND', `deck ${id} not found`);
        const next = {
          ...deck,
          title: clean,
          updatedAt: Math.max(Date.now(), deck.updatedAt + 1),
          rev: deck.rev + 1,
        };
        await put('decks', next);
        return next;
      });
    },

    async deleteDeck(id) {
      return write(['decks', 'slides', 'stylesheets', 'media'], async (tx) => {
        const deck = await tx.objectStore('decks').get(id);
        if (!deck) return false;
        const slideStore = tx.objectStore('slides');
        const mine = await slideStore.index('deckId').getAll(id);
        await tx.objectStore('decks').delete(id);
        for (const s of mine) await slideStore.delete(s.id);
        // sweep: keep whatever any remaining slide still references
        const remaining = await slideStore.getAll();
        const keepCss = new Set(remaining.map((s) => s.cssId));
        const keepMedia = new Set(remaining.flatMap((s) => s.mediaIds));
        const candidateCss = new Set(mine.map((s) => s.cssId));
        const candidateMedia = new Set(mine.flatMap((s) => s.mediaIds));
        for (const c of candidateCss)
          if (!keepCss.has(c)) await tx.objectStore('stylesheets').delete(c);
        for (const m of candidateMedia)
          if (!keepMedia.has(m)) await tx.objectStore('media').delete(m);
        return true;
      });
    },

    async usage() {
      const decks = (await db.getAll('decks')).map((d) => ({
        id: d.id,
        title: d.title,
        bytes: d.bytes,
      }));
      let estimate = null;
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        try {
          const { usage, quota } = await navigator.storage.estimate();
          estimate = { usage, quota };
        } catch {
          estimate = null;
        }
      }
      return { decks, total: decks.reduce((n, d) => n + d.bytes, 0), estimate };
    },

    close() {
      db.close();
    },
  };
}
