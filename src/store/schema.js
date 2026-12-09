// Record builders and validation for the store (PLAN §3.3). Pure functions, no IndexedDB.
import { newId, isId } from './ids.js';

export const SCHEMA = 1;

export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'StoreError';
    this.code = code;
  }
}

const bad = (message) => new StoreError('INVALID', message);

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

/** Normalise media bytes (Blob, ArrayBuffer or typed array) to a Blob. */
export function toBlob(bytes, mime) {
  if (typeof Blob !== 'undefined' && bytes instanceof Blob)
    return bytes.type === mime ? bytes : bytes.slice(0, bytes.size, mime);
  return new Blob([bytes], { type: mime });
}

/**
 * Check an import result before anything is written. Throws StoreError('INVALID').
 * Shape: {fileName, title?, stage:{width,height,show?,customShows?}, css, slides:[...], media:[{id,mime,bytes}]}
 * where each slide is {html, notes?, title?, player?, width?, height?, mediaIds?, originalIndex?}.
 */
export function validateImport(r) {
  if (!r || typeof r !== 'object') throw bad('import result must be an object');
  if (typeof r.fileName !== 'string') throw bad('fileName must be a string');
  if (r.title != null && typeof r.title !== 'string') throw bad('title must be a string');
  if (!r.stage || !isNum(r.stage.width) || !isNum(r.stage.height))
    throw bad('stage.width and stage.height are required numbers');
  if (typeof r.css !== 'string') throw bad('css must be a string');
  if (!Array.isArray(r.slides)) throw bad('slides must be an array');
  const media = r.media ?? [];
  if (!Array.isArray(media)) throw bad('media must be an array');
  const seen = new Set();
  for (const m of media) {
    if (!m || !isId(m.id)) throw bad('media id must be a UUID');
    if (seen.has(m.id)) throw bad(`duplicate media id ${m.id}`);
    seen.add(m.id);
    if (typeof m.mime !== 'string' || !m.mime) throw bad('media mime must be a non-empty string');
    const b = m.bytes;
    const ok =
      b instanceof ArrayBuffer ||
      ArrayBuffer.isView(b) ||
      (typeof Blob !== 'undefined' && b instanceof Blob);
    if (!ok) throw bad('media bytes must be a Blob, ArrayBuffer or typed array');
  }
  r.slides.forEach((s, i) => {
    if (!s || typeof s.html !== 'string') throw bad(`slide ${i}: html must be a string`);
    if (s.mediaIds != null && (!Array.isArray(s.mediaIds) || !s.mediaIds.every(isId)))
      throw bad(`slide ${i}: mediaIds must be UUIDs`);
  });
}

export function buildStylesheet(css) {
  return { id: newId(), schema: SCHEMA, css };
}

export function buildMedia(m) {
  const blob = toBlob(m.bytes, m.mime);
  return { id: m.id, schema: SCHEMA, mime: m.mime, size: blob.size, blob };
}

export function buildSlide(s, { deckId, cssId, importId, fileName, index, stage }) {
  return {
    id: newId(),
    schema: SCHEMA,
    deckId,
    source: 'pptx',
    origin: { fileName, importId, originalIndex: s.originalIndex ?? index },
    html: s.html,
    cssId,
    player: s.player ?? null,
    width: s.width ?? stage.width,
    height: s.height ?? stage.height,
    notes: s.notes ?? '',
    title: s.title ?? '',
    mediaIds: [...new Set(s.mediaIds ?? [])],
    thumbnail: null,
  };
}

/** Stored size of a deck: media sizes + HTML + CSS lengths (PLAN §3.3 T8). */
export function computeBytes({ slides, mediaSizes, css }) {
  let n = css.length;
  for (const s of slides) n += s.html.length;
  for (const size of mediaSizes) n += size;
  return n;
}

export function buildDeck({ id, title, stage, slideIds, bytes, now }) {
  return {
    id,
    schema: SCHEMA,
    title,
    createdAt: now,
    updatedAt: now,
    rev: 1,
    stage: {
      width: stage.width,
      height: stage.height,
      show: stage.show ?? null,
      customShows: stage.customShows ?? [],
    },
    slideIds,
    bytes,
  };
}

export function validateTitle(title) {
  if (typeof title !== 'string' || !title.trim()) throw bad('title must be a non-empty string');
  return title.trim();
}
