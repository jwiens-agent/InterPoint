// Messages between the main window and the presenter window (same origin, BroadcastChannel).
//   presenter -> main: {type:'hello'} {type:'bye'} {type:'cmd', cmd, index?}
//   main -> presenter: {type:'deck', deck} {type:'state', index, doc?: {html, media: Map<uuid, Blob>}} {type:'none'}
import { validateDoc } from './frame.js';
export const CHANNEL_NAME = 'interpoint-sync';

const NAV = new Set(['next', 'prev', 'first', 'last']);

/**
 * Validate a presenter command. Anything from the channel is untrusted input, so only known
 * navigation commands with an integer index (for goto) are accepted.
 * @returns {{cmd: string, index?: number} | null}
 */
export function parseCommand(msg) {
  if (!msg || msg.type !== 'cmd') return null;
  if (NAV.has(msg.cmd)) return { cmd: msg.cmd };
  if (msg.cmd === 'goto' && Number.isInteger(msg.index) && msg.index >= 0)
    return { cmd: 'goto', index: msg.index };
  return null;
}

/**
 * Main-window side of the link. `snapshot()` returns the current
 * {deck: {title,total,width,height,titles,notes}, index, doc} or null when no deck is loaded.
 * `doc` is the current slide's `{html, media: Map<uuid, Blob>}` (a Blob crosses the channel as a handle).
 * The document is sent only when the presenter does not have that slide yet: a new deck, a new slide,
 * or a (re)connect. Steps within a slide send a state message without it.
 */
export function createPresenterLink({
  snapshot,
  onCommand,
  channel = new BroadcastChannel(CHANNEL_NAME),
}) {
  let connected = false;
  let sentIndex = null; // slide whose document the presenter holds
  const sendDeck = () => {
    sentIndex = null;
    const s = snapshot();
    if (!s) return channel.postMessage({ type: 'none' });
    channel.postMessage({ type: 'deck', deck: s.deck });
    if (s.index !== null) {
      channel.postMessage({ type: 'state', index: s.index, doc: s.doc });
      sentIndex = s.index;
    }
  };
  channel.onmessage = ({ data }) => {
    if (data?.type === 'hello') {
      connected = true;
      sendDeck();
    } else if (data?.type === 'bye') {
      connected = false;
    } else {
      const c = parseCommand(data);
      if (c) onCommand(c);
    }
  };
  return {
    /** A new deck was opened (or the deck was cleared). */
    deckChanged() {
      if (connected) sendDeck();
    },
    /** The current slide changed. `docFor(index)` is called lazily: only when a presenter is listening and needs the slide. */
    stateChanged(index, docFor) {
      if (!connected) return;
      if (index === sentIndex) return channel.postMessage({ type: 'state', index });
      channel.postMessage({ type: 'state', index, doc: docFor(index) });
      sentIndex = index;
    },
    get connected() {
      return connected;
    },
    close() {
      channel.close();
    },
  };
}

/**
 * Validate a slide document received over the channel: `html` must be a string and `media` a Map whose keys
 * are UUIDs and whose values are Blobs. Anything else is dropped.
 * @returns {{html: string, media: Map<string, Blob>} | null}
 */
export function sanitizeSlideDoc(doc) {
  return validateDoc(doc);
}

/**
 * Validate and normalise a deck description received over the channel.
 * @returns {{title: string, total: number, width: number, height: number, titles: string[], notes: string[]} | null}
 */
export function sanitizeDeck(d) {
  if (!d || typeof d !== 'object') return null;
  const { total, width, height } = d;
  if (!Number.isInteger(total) || total < 0 || total > 100000) return null;
  if (!(Number.isFinite(width) && width > 0) || !(Number.isFinite(height) && height > 0))
    return null;
  const strings = (a) =>
    Array.isArray(a) && a.length === total && a.every((x) => typeof x === 'string');
  if (!strings(d.titles) || !strings(d.notes)) return null;
  return {
    title: typeof d.title === 'string' ? d.title : '',
    total,
    width,
    height,
    titles: d.titles,
    notes: d.notes,
  };
}
