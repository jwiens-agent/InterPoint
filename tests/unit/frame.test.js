import { describe, it, expect, vi, afterEach } from 'vitest';
import { installLoader, LOADER_HTML, mountDoc, validateDoc } from '../../src/frame.js';

const A = '3f2b8c1e-5a6d-4e7f-9a0b-1c2d3e4f5a6b';
const B = '9d0a7c52-1e3f-4b8a-8c6d-2f1e0a9b8c7d';
const png = () => new Blob(['png'], { type: 'image/png' });

/** A fake loader window: records what the loader does with the document and its own object URLs. */
function fakeWindow() {
  const listeners = {};
  const parent = { postMessage: vi.fn() };
  const log = [];
  let n = 0;
  const win = {
    parent,
    Blob,
    URL: { createObjectURL: (b) => (log.push(['url', b]), `blob:null/obj-${++n}`) },
    document: {
      open: () => log.push(['open']),
      write: (h) => log.push(['write', h]),
      close: () => log.push(['close']),
    },
    addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
  };
  const send = (data, source = parent) => listeners.message.forEach((fn) => fn({ data, source }));
  const writes = () => log.filter((e) => e[0] === 'write').map((e) => e[1]);
  return { win, parent, log, send, writes, fire: (t) => listeners[t]?.forEach((fn) => fn({})) };
}

describe('validateDoc', () => {
  it('accepts a string html and a Map of UUID -> Blob', () => {
    const b = png();
    const d = validateDoc({ html: '<p/>', media: new Map([[A, b]]) });
    expect(d.html).toBe('<p/>');
    expect(d.media.get(A)).toBe(b);
  });
  it('rejects anything else', () => {
    for (const d of [
      null,
      undefined,
      'x',
      {},
      { html: 1, media: new Map() },
      { html: '', media: {} },
      { html: '', media: new Map([[A, 'x']]) },
      { html: '', media: new Map([['nope', png()]]) },
    ]) {
      expect(validateDoc(d)).toBeNull();
    }
  });
});

describe('the loader (installLoader)', () => {
  it('substitutes placeholders with its own object URLs and rewrites the document once', () => {
    const f = fakeWindow();
    installLoader(f.win);
    const a = png();
    f.send({
      html: `<img src="ipmedia:${A}"><i style="background:url(ipmedia:${A})"></i><img src="ipmedia:${B}">`,
      media: new Map([
        [A, a],
        [B, png()],
      ]),
    });
    expect(f.log.map((e) => e[0])).toEqual(['url', 'url', 'open', 'write', 'close']); // one object URL per media id, even though A is used twice
    expect(f.log[0][1]).toBe(a);
    expect(f.writes()).toEqual([
      `<img src="blob:null/obj-1"><i style="background:url(blob:null/obj-1)"></i><img src="blob:null/obj-2">`,
    ]);
  });
  it('only makes object URLs for media the html uses', () => {
    const f = fakeWindow();
    installLoader(f.win);
    f.send({
      html: `<img src="ipmedia:${A}">`,
      media: new Map([
        [A, png()],
        [B, png()],
      ]),
    });
    expect(f.log.filter((e) => e[0] === 'url')).toHaveLength(1);
  });
  it('accepts exactly one message: a second one is ignored', () => {
    const f = fakeWindow();
    installLoader(f.win);
    f.send({ html: '<p>first</p>', media: new Map() });
    f.send({ html: '<p>second</p>', media: new Map() });
    expect(f.writes()).toEqual(['<p>first</p>']);
  });
  it('ignores messages that do not come from the parent (and a forgery does not use up the one message)', () => {
    const f = fakeWindow();
    installLoader(f.win);
    f.send({ html: '<p>forged</p>', media: new Map() }, { postMessage() {} }); // some other window
    f.send({ html: '<p>forged</p>', media: new Map() }, null);
    expect(f.writes()).toEqual([]);
    f.send({ html: '<p>real</p>', media: new Map() });
    expect(f.writes()).toEqual(['<p>real</p>']);
  });
  it('rejects malformed messages without touching the document', () => {
    const f = fakeWindow();
    installLoader(f.win);
    const bad = [
      null,
      'x',
      { html: 5, media: new Map() },
      { html: '<p/>' },
      { html: '<p/>', media: { [A]: png() } },
      { html: '<p/>', media: new Map([[A, 'not a blob']]) },
      { html: '<p/>', media: new Map([[A, { size: 3, type: 'image/png' }]]) },
      { html: '<p/>', media: new Map([['not-a-uuid', png()]]) },
      {
        html: '<p/>',
        media: new Map([
          [A, png()],
          ['../x', png()],
        ]),
      }, // one bad entry rejects the whole message
    ];
    for (const m of bad) f.send(m);
    expect(f.log).toEqual([]);
    f.send({ html: '<p>ok</p>', media: new Map() }); // still accepts a valid one afterwards
    expect(f.writes()).toEqual(['<p>ok</p>']);
  });
  it('leaves a placeholder with no matching media as written', () => {
    const f = fakeWindow();
    installLoader(f.win);
    f.send({
      html: `<img src="ipmedia:${A}"><img src="ipmedia:${B}">`,
      media: new Map([[A, png()]]),
    });
    expect(f.writes()).toEqual([`<img src="blob:null/obj-1"><img src="ipmedia:${B}">`]);
  });
  it('matches ids case-insensitively and ignores text that is not a placeholder', () => {
    const f = fakeWindow();
    installLoader(f.win);
    f.send({
      html: `ipmedia:${A.toUpperCase()} ipmedia:123 ipmedia: IPMEDIA`,
      media: new Map([[A, png()]]),
    });
    expect(f.writes()).toEqual(['blob:null/obj-1 ipmedia:123 ipmedia: IPMEDIA']);
  });
  it('treats html as text: nothing in it is evaluated by the loader', () => {
    const f = fakeWindow();
    installLoader(f.win);
    globalThis.__pwned = false;
    f.send({
      html: `<script>globalThis.__pwned=true</script>${'${'}globalThis.__pwned=true}`,
      media: new Map(),
    });
    expect(globalThis.__pwned).toBe(false);
    expect(installLoader.toString()).not.toMatch(/\beval\s*\(|\bFunction\s*\(|\bimport\s*\(/);
  });
  it('tells the parent when the written document has loaded', () => {
    const f = fakeWindow();
    installLoader(f.win);
    f.send({ html: '<p/>', media: new Map() });
    expect(f.parent.postMessage).not.toHaveBeenCalled();
    f.fire('load');
    expect(f.parent.postMessage).toHaveBeenCalledWith({ interpoint: 'frame-ready' }, '*');
  });
  it('the serialised loader document behaves the same as the function', () => {
    const script = /<script>([\s\S]*)<\/script>/.exec(LOADER_HTML)[1];
    expect(script).not.toContain('</script>');
    const f = fakeWindow();
    new Function('window', script)(f.win); // test-only: run the text the iframe receives against a fake window
    f.send({ html: `<img src="ipmedia:${A}">`, media: new Map([[A, png()]]) });
    expect(f.writes()).toEqual(['<img src="blob:null/obj-1">']);
  });
});

describe('mountDoc', () => {
  const realAdd = globalThis.addEventListener;
  const realRemove = globalThis.removeEventListener;
  afterEach(() => {
    globalThis.addEventListener = realAdd;
    globalThis.removeEventListener = realRemove;
  });
  function setup() {
    const win = {};
    const handlers = [];
    globalThis.addEventListener = (t, fn) => t === 'message' && handlers.push(fn);
    globalThis.removeEventListener = (t, fn) =>
      handlers.splice(0, handlers.length, ...handlers.filter((h) => h !== fn));
    const posted = [];
    const contentWindow = { postMessage: (m, o) => posted.push([m, o]) };
    let onLoad = [];
    const iframe = {
      dataset: {},
      srcdoc: '',
      contentWindow,
      addEventListener: (t, fn) => t === 'load' && onLoad.push(fn),
    };
    return {
      iframe,
      posted,
      contentWindow,
      win,
      load: () => onLoad.splice(0).forEach((fn) => fn()),
      message: (e) => [...handlers].forEach((fn) => fn(e)),
    };
  }
  it('loads the loader document, then posts exactly {html, media} to the frame', () => {
    const s = setup();
    const media = new Map([[A, png()]]);
    mountDoc(s.iframe, { html: '<p/>', media });
    expect(s.iframe.srcdoc).toBe(LOADER_HTML + '<!--' + s.iframe.dataset.mount + '-->');
    expect(s.posted).toEqual([]); // not before the loader frame has loaded
    s.load();
    expect(s.posted).toHaveLength(1);
    expect(Object.keys(s.posted[0][0]).sort()).toEqual(['html', 'media']);
    expect(s.posted[0][0].media).toBe(media);
  });
  it('calls onReady once, only for the frame it mounted into', () => {
    const s = setup();
    const onReady = vi.fn();
    mountDoc(s.iframe, { html: '', onReady });
    s.load();
    s.message({ source: {}, data: { interpoint: 'frame-ready' } }); // another window
    s.message({ source: s.contentWindow, data: { interpoint: 'other' } });
    expect(onReady).not.toHaveBeenCalled();
    s.message({ source: s.contentWindow, data: { interpoint: 'frame-ready' } });
    s.message({ source: s.contentWindow, data: { interpoint: 'frame-ready' } });
    expect(onReady).toHaveBeenCalledTimes(1);
  });
  it('a newer mount on the same frame cancels the earlier one', () => {
    const s = setup();
    const first = vi.fn();
    const second = vi.fn();
    mountDoc(s.iframe, { html: '<p>1</p>', onReady: first });
    mountDoc(s.iframe, { html: '<p>2</p>', onReady: second });
    s.load();
    expect(s.posted.map((p) => p[0].html)).toEqual(['<p>2</p>']);
    s.message({ source: s.contentWindow, data: { interpoint: 'frame-ready' } });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
