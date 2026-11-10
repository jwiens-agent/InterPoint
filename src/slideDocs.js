// One-slide documents as shared Blob URLs. The thumbnails and the presenter window both load the
// same URL (Blob URLs work across same-origin windows while this page stays open), so a slide's
// document is built once and never sent over a channel.
export function createSlideDocs() {
  let build = null;
  const cache = new Map();
  const api = {
    /** Replace the document source (revokes everything built for the previous deck). */
    set(buildFn) {
      api.clear();
      build = buildFn;
    },
    /** Blob URL for the slide at presentation position `pos` (built on first use). */
    url(pos) {
      if (!build) throw new Error('no deck');
      if (!cache.has(pos)) cache.set(pos, URL.createObjectURL(new Blob([build(pos)], { type: 'text/html' })));
      return cache.get(pos);
    },
    clear() {
      for (const u of cache.values()) URL.revokeObjectURL(u);
      cache.clear();
      build = null;
    },
  };
  return api;
}
