// Runs PPTX2HTML convert() off the UI thread (convert is synchronous).
import { convert } from '../vendor/PPTX2HTML/src/index.js';

self.onmessage = ({ data: { id, bytes, options } }) => {
  const t0 = performance.now();
  try {
    const { html, presentation, diagnostics } = convert(new Uint8Array(bytes), options);
    self.postMessage({
      id, ok: true, html, diagnostics,
      slideCount: presentation.slides?.length ?? null,
      ms: performance.now() - t0,
    });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e?.message ?? e), ms: performance.now() - t0 });
  }
};
