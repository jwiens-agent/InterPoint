import { convertInWorker, renderInWorker } from './convertClient.js';
import { assembleDeck, toSlideRecords } from './assembler.js';
import { PLAYER_SOURCE } from '../vendor/PPTX2HTML/src/generated/player-source.js';
import { checkFile } from './validate.js';
import { createViewer } from './viewer.js';
import { createDeck, parseSlideHash, slideHash } from './deck.js';
import { createSidebar, thumbnailDoc } from './thumbnails.js';
import { createSlideDocs } from './slideDocs.js';
import { createPresenterLink } from './sync.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const status = $('status');
const buttons = ['first', 'prev', 'next', 'last', 'fs'].map($);
const setEnabled = (on) => buttons.forEach((b) => (b.disabled = !on));
const setStatus = (msg, isError = false) => {
  status.textContent = msg;
  status.classList.toggle('error', isError);
};

const slideDocs = createSlideDocs(); // one-slide documents shared by thumbnails and the presenter window
const sidebar = createSidebar($('thumbs'), { onSelect: (pos) => viewer.cmd('goto', { index: pos }) });
let deck = null; // createDeck() of the loaded deck (null with ?legacy)
let deckInfo = null; // {title, width, height} of the loaded deck
let pendingPos = null; // position from the URL hash, applied once the new deck first reports

const link = createPresenterLink({
  snapshot() {
    if (!deck) return null;
    const index = viewer.state?.index ?? null;
    return {
      deck: {
        ...deckInfo,
        total: deck.total,
        titles: deck.slides.map((_, pos) => deck.title(pos)),
        notes: deck.slides.map((_, pos) => deck.notes(pos)),
      },
      index,
      url: index === null ? undefined : slideDocs.url(index),
    };
  },
  // Commands from the presenter window drive the main deck exactly like the toolbar does.
  onCommand: (c) => viewer.cmd(c.cmd, c.cmd === 'goto' ? { index: c.index } : {}),
});

function showNotes(pos) {
  const box = $('notesBox');
  box.hidden = !deck;
  if (!deck) return;
  const text = deck.notes(pos);
  $('notes').textContent = text || 'No notes for this slide.';
  $('notes').classList.toggle('empty', !text);
}

const viewer = createViewer($('viewer'), (s) => {
  setEnabled(true); // the deck is loaded and listening; commands sent earlier would be lost
  sidebar.start(); // main deck first; thumbnails load after it is usable
  if (pendingPos !== null) {
    const p = pendingPos;
    pendingPos = null;
    if (p !== s.index) {
      viewer.cmd('goto', { index: p }); // the resulting state report updates the UI
      return;
    }
  }
  $('counter').textContent = `Slide ${s.index + 1} of ${s.total}`;
  showNotes(s.index);
  sidebar.setCurrent(s.index);
  if (deck) link.stateChanged(s.index, (i) => slideDocs.url(i));
  if (location.hash !== slideHash(s.index)) history.replaceState(null, '', slideHash(s.index));
});

function showDiagnostics(list) {
  $('diag').replaceChildren(
    ...list.map((d) => {
      const li = document.createElement('li');
      li.textContent = `[${d.kind}] ${d.message}${d.count > 1 ? ` (×${d.count})` : ''}`;
      return li;
    }),
  );
  $('diagBox').hidden = list.length === 0;
  $('diagSummary').textContent = `Diagnostics (${list.length})`;
}

// ?legacy renders with the library's own convert() page: the Phase 1 reference output.
const LEGACY = new URLSearchParams(location.search).has('legacy');
let loadToken = 0;
async function openFile(file, { legacy = LEGACY } = {}) {
  const token = ++loadToken;
  const err = await checkFile(file);
  if (err) {
    setStatus(err, true); // keep the current deck, if any
    return;
  }
  stage.classList.add('busy');
  setStatus(`Converting ${file.name}…`);
  const bytes = await file.arrayBuffer();
  const r = legacy ? await convertInWorker(bytes) : await renderInWorker(bytes);
  if (token !== loadToken) return;
  stage.classList.remove('busy');
  if (!r.ok) {
    setStatus(`Could not convert "${file.name}": ${r.error}`, true);
    return;
  }
  const html = legacy
    ? r.html
    : assembleDeck({ ...toSlideRecords(r), playerSource: PLAYER_SOURCE, title: r.title || file.name });
  const hadDeck = !!viewer.state || stage.classList.contains('loaded');
  deck = r.data ? createDeck(r.data) : null;
  // A #slide-N link applies to the first deck opened on this page, not to one that replaces another.
  pendingPos = deck && !hadDeck ? parseSlideHash(location.hash, deck.total) : null;
  setEnabled(false);
  viewer.show(html);
  stage.classList.add('loaded');
  if (deck) {
    const rec = toSlideRecords(r);
    deckInfo = { title: r.title || file.name, width: rec.deck.width, height: rec.deck.height };
    sidebar.clear();
    slideDocs.set((pos) =>
      thumbnailDoc({ record: rec.slides[deck.slides[pos].raw], css: rec.css, deck: rec.deck, playerSource: PLAYER_SOURCE }),
    );
    sidebar.load({
      slides: deck.slides.map((_, pos) => ({ title: deck.title(pos) })),
      width: rec.deck.width,
      height: rec.deck.height,
      url: slideDocs.url,
    });
    $('sidebar').hidden = $('toggleSidebar').getAttribute('aria-pressed') !== 'true';
    $('toggleSidebar').disabled = false;
    $('presenter').disabled = false;
  } else {
    deckInfo = null;
    sidebar.clear();
    slideDocs.clear();
    $('sidebar').hidden = true;
    $('toggleSidebar').disabled = true;
    $('presenter').disabled = true;
  }
  link.deckChanged();
  $('counter').textContent = `Slide 1 of ${deck?.total ?? r.slideCount ?? '?'}`;
  showNotes(0);
  showDiagnostics(r.diagnostics);
  setStatus(`${file.name} · ${r.slideCount} slides · converted in ${(r.ms / 1000).toFixed(1)} s`);
  document.title = `${file.name} — InterPoint`;
}

$('file').addEventListener('change', (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) openFile(f);
});
for (const id of ['first', 'prev', 'next', 'last']) {
  $(id).addEventListener('click', () => viewer.cmd(id));
}
$('fs').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.().then(() => $('viewer').focus()).catch(() => {});
});
addEventListener('dragover', (e) => {
  e.preventDefault();
  stage.classList.add('dragover');
});
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) stage.classList.remove('dragover');
});
addEventListener('drop', (e) => {
  e.preventDefault();
  stage.classList.remove('dragover');
  const f = e.dataTransfer?.files?.[0];
  if (f) openFile(f);
});
// Keys pressed while the toolbar has focus drive the deck too.
addEventListener('keydown', (e) => {
  if (e.target.tagName !== 'BUTTON' && e.target !== document.body) return;
  const map = { ArrowRight: 'next', ArrowLeft: 'prev', PageDown: 'next', PageUp: 'prev', Home: 'first', End: 'last' };
  if (map[e.key] && !$('prev').disabled) {
    e.preventDefault();
    viewer.cmd(map[e.key]);
  }
});
$('toggleSidebar').addEventListener('click', () => {
  const show = $('sidebar').hidden;
  $('sidebar').hidden = !show;
  $('toggleSidebar').setAttribute('aria-pressed', String(show));
});
// Opening with the same window name focuses the existing presenter window instead of adding another.
$('presenter').addEventListener('click', () => {
  window.open('presenter.html', 'interpoint-presenter', 'popup,width=1100,height=720');
});
addEventListener('hashchange', () => {
  const pos = deck ? parseSlideHash(location.hash, deck.total) : null;
  if (pos !== null && pos !== viewer.state?.index) viewer.cmd('goto', { index: pos });
});
window.interpoint = {
  openFile,
  viewer,
  get deck() {
    return deck;
  },
};
