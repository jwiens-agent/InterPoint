import { injectBridge } from './bridge.js';

/** Sandboxed viewer: Blob URL in an iframe with scripts but an opaque origin. */
export function createViewer(iframe, onState) {
  let url = null;
  let state = null;
  addEventListener('message', (e) => {
    if (e.source !== iframe.contentWindow) return;
    if (e.data?.interpoint === 'state') {
      state = e.data.state;
      onState(state);
    }
  });
  return {
    show(html) {
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([injectBridge(html)], { type: 'text/html' }));
      iframe.src = url;
      iframe.addEventListener('load', () => iframe.focus(), { once: true });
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
