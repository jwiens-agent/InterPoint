// One-slide documents `{html, media}` for the thumbnails and the presenter window (PLAN T10). Built on first use
// and cached per presentation position. The media are Blob handles (only the slide's own media plus the shared
// stylesheet's), so keeping or sending a document copies no media bytes. Frames show them through src/frame.js.
export function createSlideDocs() {
  let build = null;
  const cache = new Map();
  const api = {
    /** Replace the document source (drops everything built for the previous deck). `buildFn(pos)` returns {html, media}. */
    set(buildFn) {
      api.clear();
      build = buildFn;
    },
    /** `{html, media}` for the slide at presentation position `pos` (built on first use). */
    doc(pos) {
      if (!build) throw new Error('no deck');
      if (!cache.has(pos)) cache.set(pos, build(pos));
      return cache.get(pos);
    },
    clear() {
      cache.clear();
      build = null;
    },
  };
  return api;
}
