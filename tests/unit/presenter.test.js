import { describe, it, expect, vi } from 'vitest';
import { createTimer, formatElapsed } from '../../src/timer.js';
import { parseCommand, createPresenterLink, sanitizeDeck, sanitizeSlideDoc } from '../../src/sync.js';
import { createSlideDocs } from '../../src/slideDocs.js';

describe('timer', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, tick: (ms) => (t += ms) };
  };
  it('counts while running, stops while paused, resumes', () => {
    const c = clock();
    const t = createTimer(c.now);
    expect(t.elapsed()).toBe(0);
    t.start();
    c.tick(1500);
    expect(t.elapsed()).toBe(1500);
    t.pause();
    c.tick(10000);
    expect(t.elapsed()).toBe(1500);
    expect(t.running).toBe(false);
    t.start();
    c.tick(500);
    expect(t.elapsed()).toBe(2000);
  });
  it('start and pause are idempotent', () => {
    const c = clock();
    const t = createTimer(c.now);
    t.start();
    c.tick(100);
    t.start(); // must not restart the interval
    c.tick(100);
    expect(t.elapsed()).toBe(200);
    t.pause();
    t.pause();
    expect(t.elapsed()).toBe(200);
  });
  it('reset zeroes the time and keeps the running state', () => {
    const c = clock();
    const t = createTimer(c.now);
    t.start();
    c.tick(5000);
    t.reset();
    expect(t.elapsed()).toBe(0);
    expect(t.running).toBe(true);
    c.tick(300);
    expect(t.elapsed()).toBe(300);
    t.pause();
    t.reset();
    c.tick(1000);
    expect(t.elapsed()).toBe(0);
    expect(t.running).toBe(false);
  });
});

describe('formatElapsed', () => {
  it('formats mm:ss and h:mm:ss', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(999)).toBe('00:00');
    expect(formatElapsed(65_000)).toBe('01:05');
    expect(formatElapsed(59 * 60_000 + 59_000)).toBe('59:59');
    expect(formatElapsed(3_725_000)).toBe('1:02:05');
    expect(formatElapsed(-5)).toBe('00:00');
  });
});

describe('parseCommand', () => {
  it('accepts navigation commands and integer goto', () => {
    for (const cmd of ['next', 'prev', 'first', 'last']) expect(parseCommand({ type: 'cmd', cmd })).toEqual({ cmd });
    expect(parseCommand({ type: 'cmd', cmd: 'goto', index: 3 })).toEqual({ cmd: 'goto', index: 3 });
  });
  it('rejects everything else', () => {
    const bad = [
      null,
      undefined,
      {},
      { type: 'cmd' },
      { type: 'cmd', cmd: 'seek', index: 1 },
      { type: 'cmd', cmd: 'goto' },
      { type: 'cmd', cmd: 'goto', index: -1 },
      { type: 'cmd', cmd: 'goto', index: 1.5 },
      { type: 'cmd', cmd: 'goto', index: '2' },
      { type: 'state', cmd: 'next' },
      { type: 'cmd', cmd: '__proto__' },
    ];
    for (const m of bad) expect(parseCommand(m)).toBeNull();
  });
});

describe('presenter link', () => {
  function fake() {
    const sent = [];
    const channel = { postMessage: (m) => sent.push(m), close: () => {}, onmessage: null };
    return { sent, channel, recv: (data) => channel.onmessage({ data }) };
  }
  const snap = {
    deck: { title: 't', total: 2, width: 1, height: 1, titles: ['a', 'b'], notes: ['', 'n'] },
    index: 1,
    doc: { html: '<p>1</p>', media: new Map() },
  };
  it('sends nothing until a presenter says hello, then sends deck and state', () => {
    const f = fake();
    const link = createPresenterLink({ snapshot: () => snap, onCommand() {}, channel: f.channel });
    link.deckChanged();
    link.stateChanged(0, () => ({ html: 'u', media: new Map() }));
    expect(f.sent).toEqual([]);
    f.recv({ type: 'hello' });
    expect(f.sent).toEqual([
      { type: 'deck', deck: snap.deck },
      { type: 'state', index: 1, doc: snap.doc },
    ]);
  });
  it('tells a connected presenter when there is no deck', () => {
    const f = fake();
    createPresenterLink({ snapshot: () => null, onCommand() {}, channel: f.channel });
    f.recv({ type: 'hello' });
    expect(f.sent).toEqual([{ type: 'none' }]);
  });
  it('builds the slide document lazily, only while connected; stops after bye', () => {
    const f = fake();
    const d2 = { html: '<p>2</p>', media: new Map() };
    const docFor = vi.fn(() => d2);
    const link = createPresenterLink({ snapshot: () => snap, onCommand() {}, channel: f.channel });
    link.stateChanged(2, docFor);
    expect(docFor).not.toHaveBeenCalled();
    f.recv({ type: 'hello' });
    f.sent.length = 0;
    link.stateChanged(2, docFor);
    expect(f.sent).toEqual([{ type: 'state', index: 2, doc: d2 }]);
    f.recv({ type: 'bye' });
    f.sent.length = 0;
    link.stateChanged(3, docFor);
    expect(f.sent).toEqual([]);
  });
  it('sends a slide document once: steps within the same slide carry none, a reconnect resends it', () => {
    const f = fake();
    const docFor = vi.fn(() => ({ html: 'x', media: new Map() }));
    const link = createPresenterLink({ snapshot: () => snap, onCommand() {}, channel: f.channel });
    f.recv({ type: 'hello' }); // sends slide 1
    f.sent.length = 0;
    link.stateChanged(1, docFor);
    link.stateChanged(1, docFor);
    expect(f.sent).toEqual([{ type: 'state', index: 1 }, { type: 'state', index: 1 }]);
    expect(docFor).not.toHaveBeenCalled();
    link.stateChanged(0, docFor);
    expect(docFor).toHaveBeenCalledTimes(1);
    expect(f.sent[2]).toMatchObject({ type: 'state', index: 0, doc: { html: 'x' } });
    f.sent.length = 0;
    link.deckChanged(); // new deck: the presenter lost its slide
    expect(f.sent[1]).toMatchObject({ type: 'state', index: 1, doc: snap.doc });
  });
  it('forwards only valid commands', () => {
    const f = fake();
    const got = [];
    createPresenterLink({ snapshot: () => snap, onCommand: (c) => got.push(c), channel: f.channel });
    f.recv({ type: 'cmd', cmd: 'next' });
    f.recv({ type: 'cmd', cmd: 'rm -rf' });
    f.recv({ type: 'cmd', cmd: 'goto', index: 4 });
    expect(got).toEqual([{ cmd: 'next' }, { cmd: 'goto', index: 4 }]);
  });
});

describe('slideDocs', () => {
  it('builds a document once per slide, and drops them on clear', () => {
    const docs = createSlideDocs();
    const build = vi.fn((p) => ({ html: `<p>${p}</p>`, media: new Map() }));
    docs.set(build);
    const a = docs.doc(2);
    expect(a.html).toBe('<p>2</p>');
    expect(docs.doc(2)).toBe(a);
    expect(docs.doc(3)).not.toBe(a);
    expect(build).toHaveBeenCalledTimes(2);
    docs.clear();
    expect(() => docs.doc(2)).toThrow();
  });
  it('set() discards the previous deck', () => {
    const docs = createSlideDocs();
    docs.set(() => ({ html: 'a', media: new Map() }));
    const a = docs.doc(0);
    docs.set(() => ({ html: 'b', media: new Map() }));
    expect(docs.doc(0)).not.toBe(a);
    expect(docs.doc(0).html).toBe('b');
  });
});

describe('sanitizeSlideDoc', () => {
  const id = '3f2b8c1e-5a6d-4e7f-9a0b-1c2d3e4f5a6b';
  const blob = new Blob(['x'], { type: 'image/png' });
  it('accepts html plus a Map of UUID -> Blob', () => {
    const d = sanitizeSlideDoc({ html: '<p>x</p>', media: new Map([[id, blob]]) });
    expect(d.html).toBe('<p>x</p>');
    expect(d.media.get(id)).toBe(blob);
    expect(sanitizeSlideDoc({ html: '', media: new Map() }).media.size).toBe(0);
  });
  it('rejects non-string html, non-Blob media, non-UUID keys and non-Map media', () => {
    const bad = [
      null,
      'x',
      {},
      { html: 5, media: new Map() },
      { html: '<p></p>' },
      { html: '', media: { [id]: blob } },
      { html: '', media: [[id, blob]] },
      { html: '', media: new Map([[id, 'not a blob']]) },
      { html: '', media: new Map([[id, { size: 1, type: 'image/png' }]]) },
      { html: '', media: new Map([['not-a-uuid', blob]]) },
      { html: '', media: new Map([['../etc/passwd', blob]]) },
      { html: '', media: new Map([[5, blob]]) },
    ];
    for (const d of bad) expect(sanitizeSlideDoc(d)).toBeNull();
  });
  it('drops unknown fields', () => {
    expect(Object.keys(sanitizeSlideDoc({ html: '', media: new Map(), onload: 'x' }))).toEqual(['html', 'media']);
  });
});

describe('sanitizeDeck', () => {
  const good = { title: 'T', total: 2, width: 1280, height: 720, titles: ['a', 'b'], notes: ['', 'n'] };
  it('accepts a well-formed deck', () => {
    expect(sanitizeDeck(good)).toEqual(good);
    expect(sanitizeDeck({ ...good, total: 0, titles: [], notes: [] })?.total).toBe(0);
  });
  it('defaults a non-string title and drops unknown fields', () => {
    expect(sanitizeDeck({ ...good, title: 5, extra: 'x' })).toEqual({ ...good, title: '' });
  });
  it('rejects malformed input', () => {
    const bad = [
      null,
      'x',
      { ...good, total: -1 },
      { ...good, total: 1.5 },
      { ...good, total: 1e9 },
      { ...good, width: 0 },
      { ...good, height: NaN },
      { ...good, width: '1280' },
      { ...good, titles: ['a'] },
      { ...good, notes: ['', 5] },
      { ...good, notes: undefined },
    ];
    for (const d of bad) expect(sanitizeDeck(d)).toBeNull();
  });
});
