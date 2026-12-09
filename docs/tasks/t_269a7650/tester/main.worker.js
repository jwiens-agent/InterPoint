// Runs PPTX2HTML off the UI thread (conversion is synchronous).
//   kind 'convert' -> the library's finished page (Phase 1 path, kept as the reference output)
//   kind 'render'  -> slides + css + player data, for our own deck assembler (Phase 2)
import { convert, loadPresentation, renderSlides } from '../../../../vendor/PPTX2HTML/src/index.js';
import { unfreezeGifs } from '../../../../src/gifFix.js';

self.onmessage = ({ data: { id, kind = 'convert', bytes, options } }) => {
  const t0 = performance.now();
  try {
    const u8 = new Uint8Array(bytes);
    if (kind === 'render') {
      const pres = loadPresentation(u8, options);
      const rendered = renderSlides(pres, options);
      const { css, data } = rendered;
      const slides = rendered.slides.map(unfreezeGifs); // Chrome would freeze GIFs in the sandboxed iframe
      self.postMessage({
        id, ok: true, slides, css, data,
        title: pres.props?.title || '',
        diagnostics: pres.diagnostics.list(),
        slideCount: pres.slides.length,
        ms: performance.now() - t0,
      });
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
