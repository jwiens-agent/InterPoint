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

export function convertInWorker(bytes, options = { mode: 'deck' }) {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    get().postMessage({ id, bytes, options }, [bytes]);
  });
}
