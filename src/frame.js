// Sandboxed media loader (PLAN §3.3, D10). Converted HTML lives in iframes WITHOUT allow-same-origin, and an
// opaque-origin frame cannot load the parent's `blob:` URLs. So every such iframe first loads one fixed loader
// document (below). The parent then posts it `{html, media}` once; the loader makes its OWN object URLs for the
// Blobs, swaps them for the `ipmedia:<uuid>` placeholders in the html, and rewrites itself with document.open/
// write/close. Blobs are handles: mounting the same media in many frames copies no bytes.
//
// Messages are untrusted: the loader accepts exactly one message, only from `parent`, and checks its shape.
// Nothing from the message is evaluated (no eval/Function); the html is only handed to document.write, which
// is how the deck's own scripts run in the frame, exactly as when it was loaded from a Blob URL.

export const PLACEHOLDER_RE =
  /ipmedia:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/gi;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Pure check of a slide document. Returns `{html, media: Map<uuid, Blob>}` or null.
 * `BlobCtor` is the Blob class of the realm that checks (the loader frame's own, in the frame).
 */
export function validateDoc(doc, BlobCtor = Blob) {
  if (!doc || typeof doc !== 'object' || typeof doc.html !== 'string') return null;
  const { media } = doc;
  if (!(media instanceof Map)) return null;
  const out = new Map();
  for (const [id, blob] of media) {
    if (typeof id !== 'string' || !UUID_RE.test(id) || !(blob instanceof BlobCtor)) return null;
    out.set(id, blob);
  }
  return { html: doc.html, media: out };
}

/**
 * The loader's behaviour. It is also serialised into the loader document (`.toString()`), so it must stay
 * self-contained: no imports, no references to module scope.
 * @param {object} win the loader frame's window (injectable for tests)
 */
export function installLoader(win) {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const PLACEHOLDER =
    /ipmedia:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/gi;
  let used = false;
  win.addEventListener('message', (e) => {
    if (used || e.source !== win.parent) return; // exactly one message, only from the embedding page
    const d = e.data;
    if (!d || typeof d !== 'object' || typeof d.html !== 'string' || !(d.media instanceof Map))
      return;
    const urls = new Map();
    for (const [id, blob] of d.media) {
      if (typeof id !== 'string' || !UUID.test(id) || !(blob instanceof win.Blob)) return; // reject the whole message
      urls.set(id.toLowerCase(), blob);
    }
    used = true;
    const made = new Map();
    // A placeholder with no media stays as written (an unloadable ipmedia: URL, nothing else happens).
    const html = d.html.replace(PLACEHOLDER, (m, id) => {
      id = id.toLowerCase();
      if (!urls.has(id)) return m;
      if (!made.has(id)) made.set(id, win.URL.createObjectURL(urls.get(id)));
      return made.get(id);
    });
    const doc = win.document;
    doc.open();
    doc.write(html);
    doc.close();
    // The parent's iframe `load` event fires for the loader, long before this document has loaded.
    win.addEventListener('load', () => win.parent.postMessage({ interpoint: 'frame-ready' }, '*'));
  });
}

export const LOADER_HTML = `<!doctype html><meta charset="utf-8"><title></title><script>(${installLoader.toString()})(window)</script>`;

let nonce = 0;

/**
 * Show `{html, media}` in a sandboxed iframe through the loader. The caller owns the iframe's `sandbox`
 * attribute (never `allow-same-origin`). Mounting again on the same iframe replaces the earlier document
 * (a still-pending earlier mount never delivers).
 * @param {HTMLIFrameElement} iframe
 * @param {{html: string, media?: Map<string, Blob>, onReady?: () => void}} p
 *   onReady runs once the written document has fully loaded (the iframe's own `load` event only reports the loader)
 */
export function mountDoc(iframe, { html, media = new Map(), onReady }) {
  const mine = ++nonce;
  iframe.dataset.mount = String(mine);
  const stale = () => iframe.dataset.mount !== String(mine);
  const onLoad = () => {
    if (stale()) return;
    iframe.contentWindow?.postMessage({ html, media }, '*');
  };
  const onMessage = (e) => {
    if (stale()) return removeEventListener('message', onMessage);
    if (e.source !== iframe.contentWindow || e.data?.interpoint !== 'frame-ready') return;
    removeEventListener('message', onMessage);
    onReady?.();
  };
  iframe.addEventListener('load', onLoad, { once: true });
  if (onReady) addEventListener('message', onMessage);
  iframe.srcdoc = `${LOADER_HTML}<!--${mine}-->`; // the comment makes every mount a fresh navigation
}
