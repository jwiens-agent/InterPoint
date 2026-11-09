import { convertInWorker, renderInWorker } from './convertClient.js';
import { assembleDeck, toSlideRecords } from './assembler.js';
import { PLAYER_SOURCE } from '../vendor/PPTX2HTML/src/generated/player-source.js';
import { checkFile } from './validate.js';
import { createViewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const status = $('status');
const buttons = ['first', 'prev', 'next', 'last', 'fs'].map($);
const setEnabled = (on) => buttons.forEach((b) => (b.disabled = !on));
const setStatus = (msg, isError = false) => {
  status.textContent = msg;
  status.classList.toggle('error', isError);
};

const viewer = createViewer($('viewer'), (s) => {
  $('counter').textContent = `Slide ${s.index + 1} of ${s.total}`;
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
  viewer.show(html);
  stage.classList.add('loaded');
  setEnabled(true);
  $('counter').textContent = `Slide 1 of ${r.slideCount ?? '?'}`;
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
window.interpoint = { openFile, viewer };
