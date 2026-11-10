import { injectBridge } from './bridge.js';

/** Sandboxed viewer: Blob URL in an iframe with scripts but an opaque origin. */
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
    show(html) {
      if (url) URL.revokeObjectURL(url);
      token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      state = null;
      url = URL.createObjectURL(new Blob([injectBridge(html, token)], { type: 'text/html' }));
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
