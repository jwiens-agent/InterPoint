// Runs PPTX2HTML off the UI thread (conversion is synchronous).
//   kind 'convert' -> the library's finished page (Phase 1 path, kept as the reference output)
//   kind 'render'  -> slides + css + player data, for our own deck assembler (Phase 2)
import { convert } from '../vendor/PPTX2HTML/src/index.js';
import { renderDeck } from './render.js';

self.onmessage = ({ data: { id, kind = 'convert', bytes, options } }) => {
  const t0 = performance.now();
  try {
    const u8 = new Uint8Array(bytes);
    if (kind === 'render') {
      // options.media: 'inline' (default, today's output) or 'separate' (ipmedia: placeholders + media list, PLAN T9)
      const { media, ...rest } = renderDeck(u8, options);
      const transfer = [];
      const out = media?.map(({ id: mid, mime, bytes: b }) => {
        // transfer the buffer itself when the view covers all of it, otherwise copy the slice
        const buf = b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer;
        if (!transfer.includes(buf)) transfer.push(buf);
        return { id: mid, mime, bytes: buf };
      });
      self.postMessage({ id, ok: true, ...rest, ...(out && { media: out }), ms: performance.now() - t0 }, transfer);
      return;
    }
    const { html, presentation, diagnostics } = convert(u8, options);
    self.postMessage({
      id, ok: true, html, diagnostics,
      slideCount: presentation.slides?.length ?? null,
      ms: performance.now() - t0,
    });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e?.message ?? e), ms: performance.now() - t0 });
  }
};
