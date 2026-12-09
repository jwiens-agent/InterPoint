let worker;
let seq = 0;
const pending = new Map();

function failAll(error) {
  for (const resolve of pending.values()) resolve({ ok: false, error });
  pending.clear();
  worker = null;
}

function get() {
  if (!worker) {
    worker = new Worker(new URL('./convert.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      pending.get(data.id)?.(data);
      pending.delete(data.id);
    };
    worker.onerror = (e) => failAll(e.message || 'Conversion failed (worker crashed).');
    worker.onmessageerror = () => failAll('Conversion failed (message error).');
  }
  return worker;
}

export function convertInWorker(bytes, options = { mode: 'deck' }, kind = 'convert') {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    get().postMessage({ id, kind, bytes, options }, [bytes]);
  });
}

/** Phase 2 path: slide HTML + css + player data (assemble with src/assembler.js).
 *  options.media = 'separate' also returns {media: [{id, mime, bytes: ArrayBuffer}], mediaIds, cssMediaIds} (PLAN T9). */
export const renderInWorker = (bytes, options = {}) => convertInWorker(bytes, options, 'render');
