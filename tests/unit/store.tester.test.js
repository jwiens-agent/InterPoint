// Tester edge cases for the T8 store (rule A). Black-box through the Store API plus raw reads.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { openDB } from 'idb';
import { openStore, StoreError } from '../../src/store/store.js';
import { makeImport } from './store.contract.js';

let store;
let fault;
const raw = async () => {
  const db = await openDB('interpoint');
  const out = {
    decks: await db.count('decks'),
    slides: await db.count('slides'),
    media: (await db.getAllKeys('media')).sort(),
    css: (await db.getAllKeys('stylesheets')).sort(),
    slideMedia: new Set((await db.getAll('slides')).flatMap((s) => s.mediaIds)),
    slideCss: new Set((await db.getAll('slides')).map((s) => s.cssId)),
  };
  db.close();
  return out;
};
const noOrphans = async () => {
  const r = await raw();
  for (const m of r.media) expect(r.slideMedia.has(m)).toBe(true);
  for (const c of r.css) expect(r.slideCss.has(c)).toBe(true);
  return r;
};
// an import that reuses media already stored (no new bytes), as T9/T10 may do
const sharing = (ids, n = 2) => ({
  ...makeImport({ slides: n }),
  slides: makeImport({ slides: n }).slides.map((s) => ({ ...s, mediaIds: ids })),
  media: [],
});

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  fault = null;
  store = await openStore({ beforeWrite: (s) => fault?.(s) });
});
afterEach(() => store.close());

describe('tester: shared media across decks', () => {
  it('interleaved saves/deletes keep shared media until the last user is gone', async () => {
    const a = await store.saveImport(
      makeImport({ slides: 2, media: [{ bytes: [1, 2, 3] }, { bytes: [4, 5] }] }),
    );
    const ids = (await store.getDeck(a.id)).slides.flatMap((s) => s.mediaIds);
    const b = await store.saveImport(sharing(ids));
    await noOrphans();
    expect((await raw()).media).toHaveLength(2);
    await store.deleteDeck(a.id);
    const c = await store.saveImport(sharing([ids[0]], 1));
    expect((await raw()).media).toHaveLength(2);
    expect((await store.getMedia(ids)).size).toBe(2);
    await store.deleteDeck(b.id);
    const mid = await noOrphans();
    expect(mid.media).toEqual([ids[0]]); // only c's medium survives
    expect((await store.getMedia(ids)).has(ids[1])).toBe(false);
    await store.deleteDeck(c.id);
    const end = await raw();
    expect([end.decks, end.slides, end.media.length, end.css.length]).toEqual([0, 0, 0, 0]);
  });

  it('a failed second save never damages the first deck sharing its media', async () => {
    const a = await store.saveImport(makeImport({ slides: 1, media: [{ bytes: [7, 7] }] }));
    const ids = (await store.getDeck(a.id)).slides[0].mediaIds;
    const before = await raw();
    fault = (s) => {
      if (s === 'decks') throw new DOMException('full', 'QuotaExceededError');
    };
    await expect(store.saveImport(sharing(ids))).rejects.toThrow();
    fault = null;
    expect(await raw()).toEqual(before);
    expect((await store.getMedia(ids)).size).toBe(1);
  });

  it('delete of a single-owner deck sweeps its slides, media and stylesheet', async () => {
    const a = await store.saveImport(makeImport({ slides: 3, media: [{ bytes: [1] }] }));
    expect((await raw()).slides).toBe(3);
    await store.deleteDeck(a.id);
    const end = await raw();
    expect([end.slides, end.media.length, end.css.length]).toEqual([0, 0, 0]);
  });
});

describe('tester: empty decks', () => {
  it('0-slide deck stores no stylesheet or media, lists, reads, renames, deletes', async () => {
    const d = await store.saveImport({ ...makeImport({ slides: 0, media: [{ bytes: [1] }] }) });
    expect(d.slideIds).toEqual([]);
    const r = await raw();
    expect([r.slides, r.media.length, r.css.length]).toEqual([0, 0, 0]);
    const got = await store.getDeck(d.id);
    expect(got.slides).toEqual([]);
    expect(got.stylesheets).toEqual([]);
    expect((await store.renameDeck(d.id, '  Empty  ')).title).toBe('Empty');
    expect((await store.listDecks()).map((x) => x.id)).toContain(d.id);
    expect(await store.deleteDeck(d.id)).toBe(true);
    expect(await store.getDeck(d.id)).toBeNull();
  });

  it('two empty imports give two distinct decks', async () => {
    const x = await store.saveImport(makeImport({ slides: 0 }));
    const y = await store.saveImport(makeImport({ slides: 0 }));
    expect(x.id).not.toBe(y.id);
    expect(await store.listDecks()).toHaveLength(2);
  });
});

describe('tester: rename edge cases', () => {
  it('renaming a missing deck throws NOT_FOUND and creates nothing', async () => {
    const err = await store.renameDeck('00000000-0000-4000-8000-000000000000', 'x').catch((e) => e);
    expect(err).toBeInstanceOf(StoreError);
    expect(err.code).toBe('NOT_FOUND');
    expect((await raw()).decks).toBe(0);
  });

  it('rename of a deleted deck throws NOT_FOUND', async () => {
    const d = await store.saveImport(makeImport());
    await store.deleteDeck(d.id);
    await expect(store.renameDeck(d.id, 'again')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rename with a whitespace-only title is INVALID and leaves the deck unchanged', async () => {
    const d = await store.saveImport(makeImport());
    await expect(store.renameDeck(d.id, '   ')).rejects.toMatchObject({ code: 'INVALID' });
    const got = await store.getDeck(d.id);
    expect(got.deck.title).toBe(d.title);
    expect(got.deck.rev).toBe(d.rev);
  });

  it('a failed rename write does not change title or rev', async () => {
    const d = await store.saveImport(makeImport());
    fault = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    await expect(store.renameDeck(d.id, 'new')).rejects.toThrow();
    fault = null;
    const got = (await store.getDeck(d.id)).deck;
    expect([got.title, got.rev]).toEqual([d.title, d.rev]);
  });
});

describe('tester: quota failure mid-save', () => {
  it('failing after N successful writes leaves nothing, for every N, with shared + new media', async () => {
    const base = await store.saveImport(makeImport({ slides: 1, media: [{ bytes: [1, 1] }] }));
    const sharedId = (await store.getDeck(base.id)).slides[0].mediaIds[0];
    const before = await raw();
    const imp = makeImport({ slides: 3, media: [{ bytes: [2] }, { bytes: [3] }] });
    imp.slides[0].mediaIds = [...imp.slides[0].mediaIds, sharedId];
    for (let n = 0; n < 8; n++) {
      let calls = 0;
      fault = () => {
        if (calls++ === n) throw new DOMException('full', 'QuotaExceededError');
      };
      const res = await store.saveImport(imp).then(
        () => 'ok',
        (e) => e,
      );
      fault = null;
      if (res === 'ok') {
        // n beyond the write count: save succeeded, clean up and stop
        expect(n).toBeGreaterThanOrEqual(7);
        break;
      }
      expect(res.name === 'QuotaExceededError' || res instanceof Error).toBe(true);
      expect(await raw()).toEqual(before);
    }
    // the store still works afterwards
    const ok = await store.saveImport(makeImport({ slides: 1 }));
    expect(await store.getDeck(ok.id)).not.toBeNull();
    await noOrphans();
  });

  it('unknown media reference is INVALID and writes nothing', async () => {
    const imp = makeImport({ slides: 1 });
    imp.slides[0].mediaIds = ['11111111-1111-4111-8111-111111111111'];
    await expect(store.saveImport(imp)).rejects.toMatchObject({ code: 'INVALID' });
    const r = await raw();
    expect([r.decks, r.slides, r.media.length, r.css.length]).toEqual([0, 0, 0, 0]);
  });
});
