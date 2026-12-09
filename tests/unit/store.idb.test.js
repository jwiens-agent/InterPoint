import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect } from 'vitest';
import { openDB } from 'idb';
import { openStore } from '../../src/store/store.js';
import { newId, isId } from '../../src/store/ids.js';
import { runStoreContract } from './store.contract.js';

// Each test gets its own fake database. `inspect` and `injectSharingDeck` read the
// raw object stores through a second connection; they are test helpers, not store API.
runStoreContract('IndexedDB (fake-indexeddb)', async () => {
  globalThis.indexedDB = new IDBFactory(); // fresh database per test (idb uses the global)
  let fault = null;
  const open = () => openStore({ beforeWrite: (s) => fault?.(s) });
  let store = await open();
  const raw = () => openDB('interpoint');
  return {
    get store() {
      return store;
    },
    async reopen() {
      store.close();
      store = await open();
      return store;
    },
    failWrites(fn) {
      fault = fn;
    },
    async inspect() {
      const db = await raw();
      const slides = await db.getAll('slides');
      const out = {
        deckCount: await db.count('decks'),
        slideCount: slides.length,
        mediaIds: await db.getAllKeys('media'),
        cssIds: await db.getAllKeys('stylesheets'),
        slideMedia: new Set(slides.flatMap((s) => s.mediaIds)),
        slideCss: new Set(slides.map((s) => s.cssId)),
      };
      db.close();
      return out;
    },
    // a second deck whose slide reuses existing media and stylesheet records
    async injectSharingDeck({ mediaId, cssId }) {
      const db = await raw();
      const deckId = newId();
      const slideId = newId();
      await db.put('slides', {
        id: slideId,
        schema: 1,
        deckId,
        source: 'pptx',
        origin: { fileName: 'b.pptx', importId: newId(), originalIndex: 0 },
        html: '<p/>',
        cssId,
        player: null,
        width: 1,
        height: 1,
        notes: '',
        title: '',
        mediaIds: [mediaId],
        thumbnail: null,
      });
      await db.put('decks', {
        id: deckId,
        schema: 1,
        title: 'shared',
        createdAt: 1,
        updatedAt: 1,
        rev: 1,
        stage: { width: 1, height: 1, show: null, customShows: [] },
        slideIds: [slideId],
        bytes: 0,
      });
      db.close();
      return deckId;
    },
    dispose() {
      store.close();
    },
  };
});

describe('ids', () => {
  it('newId gives UUIDv4', () => {
    expect(isId(newId())).toBe(true);
    expect(isId('nope')).toBe(false);
    expect(newId()).not.toBe(newId());
  });
});
