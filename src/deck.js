// Deck state: what the UI needs to know about the loaded deck, derived from the player data
// returned by renderSlides(). Slides are addressed by *position* in the presentation order
// (hidden slides excluded), the same numbering as the toolbar counter and #slide-N links.

/**
 * @param {{slides: {name?: string, notes?: string|null, hidden?: boolean}[]}} data player data
 */
export function createDeck(data) {
  const entries = data.slides
    .map((s, raw) => ({ raw, number: raw + 1, name: s.name || '', notes: s.notes || '', hidden: !!s.hidden }))
    .filter((s) => !s.hidden);
  return {
    slides: entries,
    total: entries.length,
    /** Display title of the slide at presentation position `pos`. */
    title(pos) {
      const s = entries[pos];
      return s ? s.name || `Slide ${pos + 1}` : '';
    },
    /** Speaker notes of the slide at presentation position `pos` ('' if none). */
    notes(pos) {
      return entries[pos]?.notes ?? '';
    },
  };
}

/** Parse "#slide-N" into a 0-based position, or null if absent/invalid/out of range. */
export function parseSlideHash(hash, total) {
  const m = /^#slide-(\d+)$/.exec(hash || '');
  if (!m) return null;
  const pos = Number(m[1]) - 1;
  return pos >= 0 && pos < total ? pos : null;
}

export const slideHash = (pos) => `#slide-${pos + 1}`;
