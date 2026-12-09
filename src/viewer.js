import { injectBridge } from './bridge.js';
import { mountDoc } from './frame.js';

/** Sandboxed viewer: a document in an iframe with scripts but an opaque origin. */
export function createViewer(iframe, onState) {
  let url = null;
  let state = null;
  // Each shown deck gets a unique token. State messages carrying any other token (e.g. a late
  // report from the deck being replaced) are dropped, without having to wait for the iframe's
  // `load` event (which, for huge decks, fires long after the deck is usable).
  let token = null;
  iframe.addEventListener('load', () => iframe.focus());
  addEventListener('message', (e) => {
    if (e.source !== iframe.contentWindow) return;
    const d = e.data;
    if (d?.interpoint === 'state' && d.token === token) {
      state = d.state;
      onState(state);
    }
  });
  return {
    /**
     * `media` (Map of id -> Blob, may be empty) shows the deck through the in-frame loader (src/frame.js), which
     * resolves the html's `ipmedia:` placeholders inside the sandbox. Without `media` the html is loaded from a
     * Blob URL, exactly as before (the ?legacy reference output).
     */
    show(html, media) {
      if (url) URL.revokeObjectURL(url);
      url = null;
      token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      state = null;
      const withBridge = injectBridge(html, token);
      if (media) {
        mountDoc(iframe, { html: withBridge, media });
        return;
      }
      delete iframe.dataset.mount; // a loader mount still waiting for its frame must not deliver into this document
      iframe.removeAttribute('srcdoc');
      url = URL.createObjectURL(new Blob([withBridge], { type: 'text/html' }));
      iframe.src = url;
    },
    cmd(cmd, extra = {}) {
      iframe.contentWindow?.postMessage({ interpoint: 'cmd', cmd, ...extra }, '*');
      iframe.focus();
    },
    get state() {
      return state;
    },
  };
}
