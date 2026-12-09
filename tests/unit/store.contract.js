// Behaviour tests for any Store backend (PLAN §3.3). Call runStoreContract(name, factory).
// factory() → Promise<h> where h has:
//   store            the open Store
//   reopen()         close the store and open the same database again; returns the new Store
//   failWrites(fn)   make every write call fn(storeName) first; fn may throw (simulated quota error); null clears
//   inspect()        raw view: {deckCount, slideCount, mediaIds[], cssIds[], slideMedia:Set, slideCss:Set}
//   injectSharingDeck({mediaId, cssId})  add a second deck whose one slide reuses those records; returns its id
//   dispose()        optional cleanup
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { newId } from '../../src/store/ids.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function makeImport({
  slides = 3,
  media = [],
  css = 'p{color:red}',
  fileName = 'a.pptx',
  title,
} = {}) {
  const items = media.map((m) => ({
    id: newId(),
    mime: m.mime ?? 'image/png',
    bytes: new Uint8Array(m.bytes),
  }));
  return {
    fileName,
    title,
    stage: { width: 960, height: 540, show: null, customShows: [] },
    css,
    slides: Array.from({ length: slides }, (_, i) => ({
      html: `<div>slide ${i}</div>`,
      notes: `notes ${i}`,
      title: `Title ${i}`,
      player: { index: i, anims: [`a${i}`] },
      width: 960,
      height: 540,
      mediaIds: items.length ? [items[i % items.length].id] : [],
    })),
    media: items,
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function runStoreContract(name, factory) {
  describe(`store contract: ${name}`, () => {
    let h;
    let store;
    beforeEach(async () => {
      h = await factory();
      store = h.store;
    });
    afterEach(() => h.dispose?.());

    // every media and stylesheet record must be referenced by some slide
    async function expectNoOrphans() {
      const { mediaIds, cssIds, slideCss, slideMedia } = await h.inspect();
      for (const m of mediaIds) expect(slideMedia.has(m), `orphan media ${m}`).toBe(true);
      for (const c of cssIds) expect(slideCss.has(c), `orphan stylesheet ${c}`).toBe(true);
    }

    it('AC1: round trip keeps order, html, notes, player, css, media bytes and mime', async () => {
      const imp = makeImport({
        slides: 4,
        media: [
          { mime: 'image/png', bytes: [1, 2, 3, 4, 5] },
          { mime: 'image/svg+xml', bytes: [9, 8, 7] },
        ],
      });
      const deck = await store.saveImport(imp);
      const got = await store.getDeck(deck.id);
      expect(got.slides.map((s) => s.html)).toEqual(imp.slides.map((s) => s.html));
      expect(got.slides.map((s) => s.notes)).toEqual(imp.slides.map((s) => s.notes));
      expect(got.slides.map((s) => s.player)).toEqual(imp.slides.map((s) => s.player));
      expect(got.slides.map((s) => s.origin.originalIndex)).toEqual([0, 1, 2, 3]);
      expect(got.deck.slideIds).toEqual(got.slides.map((s) => s.id));
      expect(got.stylesheets).toHaveLength(1);
      expect(got.stylesheets[0].css).toBe(imp.css);
      expect(got.slides.every((s) => s.cssId === got.stylesheets[0].id)).toBe(true);
      expect(got.deck.stage).toEqual({ width: 960, height: 540, show: null, customShows: [] });
      const ids = imp.media.map((m) => m.id);
      const media = await store.getMedia(ids);
      expect(media.size).toBe(2);
      for (const m of imp.media) {
        const blob = media.get(m.id);
        expect(blob.type).toBe(m.mime);
        expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([...m.bytes]);
      }
      expect(got.slides[0].mediaIds).toEqual([ids[0]]);
    });

    it('order survives reopening the database', async () => {
      const deck = await store.saveImport(makeImport({ slides: 5 }));
      const s2 = await h.reopen();
      const got = await s2.getDeck(deck.id);
      expect(got.slides.map((s) => s.title)).toEqual([
        'Title 0',
        'Title 1',
        'Title 2',
        'Title 3',
        'Title 4',
      ]);
    });

    it('AC2: ids are unique UUIDv4 and records carry schema 1', async () => {
      const a = await store.saveImport(
        makeImport({ slides: 20, media: [{ bytes: [1] }, { bytes: [2] }] }),
      );
      const b = await store.saveImport(makeImport({ slides: 20 }));
      const ga = await store.getDeck(a.id);
      const gb = await store.getDeck(b.id);
      const ids = [
        a.id,
        b.id,
        ...ga.slides.map((s) => s.id),
        ...gb.slides.map((s) => s.id),
        ...ga.stylesheets.map((s) => s.id),
        ...gb.stylesheets.map((s) => s.id),
      ];
      for (const id of ids) expect(id).toMatch(UUID_V4);
      expect(new Set(ids).size).toBe(ids.length);
      expect(a.schema).toBe(1);
      expect(ga.slides.every((s) => s.schema === 1)).toBe(true);
      expect(a.rev).toBe(1);
      expect(a.createdAt).toBe(a.updatedAt);
    });

    it('Q5: importing the same file twice makes two decks', async () => {
      const imp = makeImport();
      const a = await store.saveImport(imp);
      const b = await store.saveImport(imp);
      expect(a.id).not.toBe(b.id);
      expect(await store.listDecks()).toHaveLength(2);
    });

    it('AC2: rename updates title, updatedAt and rev, and survives reopening', async () => {
      const deck = await store.saveImport(makeImport());
      await sleep(5);
      const renamed = await store.renameDeck(deck.id, '  New name ');
      expect(renamed.title).toBe('New name');
      expect(renamed.rev).toBe(deck.rev + 1);
      expect(renamed.updatedAt).toBeGreaterThan(deck.updatedAt);
      expect(renamed.createdAt).toBe(deck.createdAt);
      const s2 = await h.reopen();
      const got = await s2.getDeck(deck.id);
      expect(got.deck).toMatchObject({ title: 'New name', rev: 2, updatedAt: renamed.updatedAt });
      expect((await s2.listDecks())[0].title).toBe('New name');
    });

    it('rename rejects a missing deck and an empty title', async () => {
      await expect(store.renameDeck(newId(), 'x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const deck = await store.saveImport(makeImport());
      await expect(store.renameDeck(deck.id, '   ')).rejects.toMatchObject({ code: 'INVALID' });
      expect((await store.getDeck(deck.id)).deck.rev).toBe(1);
    });

    it('title defaults to the file name without .pptx', async () => {
      const deck = await store.saveImport(makeImport({ fileName: 'Quarterly.pptx' }));
      expect(deck.title).toBe('Quarterly');
    });

    it('getDeck of a missing id is null; getMedia leaves out unknown ids', async () => {
      expect(await store.getDeck(newId())).toBeNull();
      expect((await store.getMedia([newId()])).size).toBe(0);
      expect((await store.getMedia([])).size).toBe(0);
    });

    it('empty deck (no slides) saves, reads and deletes cleanly', async () => {
      const deck = await store.saveImport(makeImport({ slides: 0, media: [{ bytes: [1] }] }));
      const got = await store.getDeck(deck.id);
      expect(got.slides).toEqual([]);
      expect(got.stylesheets).toEqual([]);
      await expectNoOrphans();
      expect(await store.deleteDeck(deck.id)).toBe(true);
    });

    it('AC3: delete removes deck and slides; shared media and css survive until both decks are gone', async () => {
      const a = await store.saveImport(makeImport({ slides: 2, media: [{ bytes: [1, 1] }] }));
      const first = await store.getDeck(a.id);
      const sharedMedia = first.slides[0].mediaIds[0];
      const sharedCss = first.stylesheets[0].id;
      // a second deck that reuses the same media and stylesheet (Phase 5 sharing)
      const second = await h.injectSharingDeck({ mediaId: sharedMedia, cssId: sharedCss });
      expect((await store.getMedia([sharedMedia])).size).toBe(1);

      expect(await store.deleteDeck(a.id)).toBe(true);
      expect(await store.getDeck(a.id)).toBeNull();
      expect((await h.inspect()).slideCount).toBe(1);
      expect((await store.getMedia([sharedMedia])).size).toBe(1);
      expect((await store.getDeck(second)).stylesheets[0].css).toBe('p{color:red}');
      await expectNoOrphans();

      await store.deleteDeck(second);
      expect((await store.getMedia([sharedMedia])).size).toBe(0);
      const rec = await h.inspect();
      expect(rec.mediaIds).toEqual([]);
      expect(rec.cssIds).toEqual([]);
      expect(rec.slideCount).toBe(0);
    });

    it('delete of a missing deck returns false and touches nothing', async () => {
      const a = await store.saveImport(makeImport({ media: [{ bytes: [1] }] }));
      expect(await store.deleteDeck(newId())).toBe(false);
      expect((await store.getDeck(a.id)).slides).toHaveLength(3);
      await expectNoOrphans();
    });

    it('AC3: no orphans after any sequence of saves and deletes', async () => {
      const live = [];
      let seed = 12345;
      const rnd = (n) => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return (seed >> 8) % n;
      };
      for (let i = 0; i < 40; i++) {
        if (live.length === 0 || rnd(3) !== 0) {
          const media = Array.from({ length: rnd(4) }, (_, k) => ({ bytes: [k, i] }));
          const d = await store.saveImport(makeImport({ slides: rnd(5), media }));
          live.push(d.id);
        } else {
          const [id] = live.splice(rnd(live.length), 1);
          await store.deleteDeck(id);
        }
        await expectNoOrphans();
      }
      for (const id of live) await store.deleteDeck(id);
      const rec = await h.inspect();
      expect([rec.mediaIds, rec.cssIds, rec.slideCount]).toEqual([[], [], 0]);
    });

    it('media in an import that no slide references is not stored', async () => {
      const imp = makeImport({ slides: 1, media: [{ bytes: [1] }, { bytes: [2] }] });
      await store.saveImport(imp);
      expect((await h.inspect()).mediaIds).toHaveLength(1);
      await expectNoOrphans();
    });

    it('AC4: a failing transaction (quota error) leaves no partial deck, whichever write fails', async () => {
      const imp = makeImport({ slides: 3, media: [{ bytes: [1] }, { bytes: [2] }] });
      // writes in order: 1 stylesheet, 2 media, 3 slides, 1 deck = 7
      for (const failAt of [1, 2, 3, 4, 5, 6, 7]) {
        let n = 0;
        h.failWrites(() => {
          if (++n === failAt) throw new DOMException('quota', 'QuotaExceededError');
        });
        await expect(store.saveImport(imp)).rejects.toMatchObject({ name: 'QuotaExceededError' });
        h.failWrites(null);
        const rec = await h.inspect();
        const counts = [rec.deckCount, rec.slideCount, rec.mediaIds.length, rec.cssIds.length];
        expect(counts, `failAt ${failAt}`).toEqual([0, 0, 0, 0]);
        expect(await store.listDecks()).toEqual([]);
      }
      // and the store still works afterwards
      const ok = await store.saveImport(imp);
      expect((await store.getDeck(ok.id)).slides).toHaveLength(3);
    });

    it('AC4: a failed save does not disturb existing decks', async () => {
      const a = await store.saveImport(makeImport({ media: [{ bytes: [1] }] }));
      h.failWrites((s) => {
        if (s === 'decks') throw new DOMException('quota', 'QuotaExceededError');
      });
      await expect(store.saveImport(makeImport({ media: [{ bytes: [2] }] }))).rejects.toThrow();
      h.failWrites(null);
      expect(await store.listDecks()).toHaveLength(1);
      expect((await store.getDeck(a.id)).slides).toHaveLength(3);
      await expectNoOrphans();
    });

    it('invalid imports are rejected before writing', async () => {
      const bad = makeImport();
      bad.slides[0].mediaIds = [newId()]; // unknown media
      await expect(store.saveImport(bad)).rejects.toMatchObject({ code: 'INVALID' });
      await expect(store.saveImport(null)).rejects.toMatchObject({ code: 'INVALID' });
      await expect(store.saveImport({ ...makeImport(), css: 5 })).rejects.toMatchObject({
        code: 'INVALID',
      });
      expect(await store.listDecks()).toEqual([]);
      expect((await h.inspect()).slideCount).toBe(0);
    });

    it('usage: bytes = media sizes + html + css lengths; total sums decks', async () => {
      const imp = makeImport({ slides: 2, media: [{ bytes: [1, 2, 3] }], css: 'abcd' });
      const deck = await store.saveImport(imp);
      const html = imp.slides.reduce((n, s) => n + s.html.length, 0);
      expect(deck.bytes).toBe(3 + html + 4);
      const b = await store.saveImport(makeImport({ slides: 1 }));
      const u = await store.usage();
      expect(u.decks.map((d) => d.bytes).sort()).toEqual([deck.bytes, b.bytes].sort());
      expect(u.total).toBe(deck.bytes + b.bytes);
      expect(u.estimate === null || typeof u.estimate === 'object').toBe(true);
    });

    it('listDecks returns newest first', async () => {
      const a = await store.saveImport(makeImport({ fileName: 'a.pptx' }));
      await sleep(5);
      const b = await store.saveImport(makeImport({ fileName: 'b.pptx' }));
      expect((await store.listDecks()).map((d) => d.id)).toEqual([b.id, a.id]);
      await sleep(5);
      await store.renameDeck(a.id, 'a again');
      expect((await store.listDecks()).map((d) => d.id)).toEqual([a.id, b.id]);
    });
  });
}
