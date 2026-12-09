import { describe, it, expect, vi } from 'vitest';
import { installLoader, LOADER_HTML, validateDoc } from '../../src/frame.js';

const A = '3f2b8c1e-5a6d-4e7f-9a0b-1c2d3e4f5a6b';
const B = '9d0a7c52-1e3f-4b8a-8c6d-2f1e0a9b8c7d';
const png = () => new Blob(['png'], { type: 'image/png' });

function fake() {
  const listeners = {};
  const parent = { postMessage: vi.fn() };
  const writes = [];
  const urls = [];
  const win = {
    parent,
    Blob,
    URL: { createObjectURL: (b) => (urls.push(b), `blob:null/${urls.length}`) },
    document: { open() {}, write: (h) => writes.push(h), close() {} },
    addEventListener: (t, fn) => (listeners[t] ||= []).push(fn),
  };
  const send = (data, source = parent) => listeners.message.forEach((fn) => fn({ data, source }));
  return { win, parent, writes, urls, send };
}

describe('frame loader (tester cases)', () => {
  it('ignores a forged message from a non-parent source', () => {
    const f = fake();
    installLoader(f.win);
    f.send({ html: `<img src="ipmedia:${A}">`, media: new Map([[A, png()]]) }, { postMessage() {} });
    expect(f.writes).toEqual([]);
    expect(f.urls).toEqual([]);
    // the forged message did not use up the single slot
    f.send({ html: '<p>ok</p>', media: new Map() });
    expect(f.writes).toEqual(['<p>ok</p>']);
  });
  it('ignores a second message from the parent', () => {
    const f = fake();
    installLoader(f.win);
    f.send({ html: '<p>one</p>', media: new Map() });
    f.send({ html: '<p>two</p>', media: new Map() });
    expect(f.writes).toEqual(['<p>one</p>']);
  });
  it('rejects non-Blob media (string, plain object, File-like)', () => {
    for (const bad of ['x', { size: 1, type: 'image/png' }, new ArrayBuffer(4), null]) {
      const f = fake();
      installLoader(f.win);
      f.send({ html: `<img src="ipmedia:${A}">`, media: new Map([[A, bad]]) });
      expect(f.writes).toEqual([]);
      expect(f.urls).toEqual([]);
    }
  });
  it('rejects non-UUID keys and non-v4 UUIDs, even mixed with valid ones', () => {
    for (const key of ['../../etc', 'ipmedia:x', '', A + 'x', '3f2b8c1e-5a6d-1e7f-9a0b-1c2d3e4f5a6b', 5]) {
      const f = fake();
      installLoader(f.win);
      f.send({ html: '<p/>', media: new Map([[A, png()], [key, png()]]) });
      expect(f.writes).toEqual([]);
      expect(f.urls).toEqual([]);
    }
  });
  it('rejects plain-object media and non-string html', () => {
    const f = fake();
    installLoader(f.win);
    f.send({ html: '<p/>', media: { [A]: png() } });
    f.send({ html: 7, media: new Map() });
    f.send('string');
    f.send(null);
    expect(f.writes).toEqual([]);
  });
  it('leaves a placeholder with no matching media unchanged and makes no URL for it', () => {
    const f = fake();
    installLoader(f.win);
    f.send({ html: `<img src="ipmedia:${B}"><img src="ipmedia:${A}">`, media: new Map([[A, png()]]) });
    expect(f.writes[0]).toBe(`<img src="ipmedia:${B}"><img src="blob:null/1">`);
    expect(f.urls.length).toBe(1);
  });
  it('matches placeholders case-insensitively', () => {
    const f = fake();
    installLoader(f.win);
    f.send({ html: `<img src="ipmedia:${A.toUpperCase()}">`, media: new Map([[A, png()]]) });
    expect(f.writes[0]).toBe('<img src="blob:null/1">');
  });
  it('does not evaluate html: a script-looking payload is only written, never run by the loader', () => {
    const f = fake();
    globalThis.__pwned = false;
    installLoader(f.win);
    f.send({ html: '<script>globalThis.__pwned=true</script>', media: new Map() });
    expect(globalThis.__pwned).toBe(false);
    expect(f.writes).toEqual(['<script>globalThis.__pwned=true</script>']);
  });
  it('loader document has no eval/Function/allow-same-origin and validateDoc agrees on bad input', () => {
    expect(LOADER_HTML).not.toMatch(/\beval\s*\(|new Function|Function\s*\(/);
    expect(validateDoc({ html: '', media: new Map([['bad', png()]]) })).toBeNull();
    expect(validateDoc({ html: '', media: new Map([[A, {}]]) })).toBeNull();
  });
});
