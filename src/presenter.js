// Presenter window: current slide, speaker notes and a timer, kept in sync with the main window.
// The slide is shown in a sandboxed iframe (a one-slide document the main window built); the page
// itself never receives or renders deck HTML.
import { CHANNEL_NAME, isSlideUrl, sanitizeDeck } from './sync.js';
import { createTimer, formatElapsed } from './timer.js';

const $ = (id) => document.getElementById(id);
const channel = new BroadcastChannel(CHANNEL_NAME);
const send = (cmd) => channel.postMessage({ type: 'cmd', cmd });
const navButtons = ['p-first', 'p-prev', 'p-next', 'p-last'].map($);

let deck = null;
let index = 0;
let iframe = null;

// --- timer: starts when the window opens ---
const timer = createTimer();
timer.start();
function paintTimer() {
  $('timer').textContent = formatElapsed(timer.elapsed());
  $('timer').classList.toggle('paused', !timer.running);
  $('p-pause').textContent = timer.running ? 'Pause' : 'Resume';
}
setInterval(paintTimer, 250);
paintTimer();
$('p-pause').addEventListener('click', () => {
  if (timer.running) timer.pause();
  else timer.start();
  paintTimer();
});
$('p-reset').addEventListener('click', () => {
  timer.reset();
  paintTimer();
});

// --- slide view: scaled to fit the pane ---
function fit() {
  if (!deck) return;
  const pane = $('slide');
  const s = Math.min(pane.clientWidth / deck.width, pane.clientHeight / deck.height) || 1;
  const box = $('slideBox');
  box.style.width = `${deck.width * s}px`;
  box.style.height = `${deck.height * s}px`;
  if (iframe) {
    iframe.style.width = `${deck.width}px`;
    iframe.style.height = `${deck.height}px`;
    iframe.style.transform = `scale(${s})`;
  }
}
new ResizeObserver(fit).observe($('slide'));

function showSlide(url) {
  const box = $('slideBox');
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.title = 'Current slide';
    iframe.setAttribute('sandbox', 'allow-scripts');
    box.append(iframe);
  }
  if (iframe.dataset.url !== url) {
    iframe.dataset.url = url;
    delete iframe.dataset.loaded;
    iframe.addEventListener('load', () => (iframe.dataset.loaded = '1'), { once: true });
    iframe.src = url;
  }
  box.hidden = false;
  fit();
}

function render() {
  const has = !!deck && deck.total > 0;
  $('message').hidden = has;
  $('slideBox').hidden = !has || !iframe;
  for (const b of navButtons) b.disabled = !has;
  $('title').textContent = deck?.title ?? '';
  $('counter').textContent = has ? `Slide ${index + 1} of ${deck.total}` : '—';
  const text = has ? deck.notes[index] || '' : '';
  $('notes').textContent = text || 'No notes for this slide.';
  $('notes').classList.toggle('empty', !text);
}

channel.onmessage = ({ data }) => {
  if (data?.type === 'deck') {
    const d = sanitizeDeck(data.deck);
    if (!d) return;
    deck = d;
    index = 0;
    iframe?.remove();
    iframe = null;
    render();
  } else if (data?.type === 'state') {
    if (!deck || !Number.isInteger(data.index) || data.index < 0 || data.index >= deck.total) return;
    index = data.index;
    if (isSlideUrl(data.url, location.origin)) showSlide(data.url);
    render();
  } else if (data?.type === 'none') {
    deck = null;
    iframe?.remove();
    iframe = null;
    render();
  }
};

// --- controls ---
const commands = { 'p-first': 'first', 'p-prev': 'prev', 'p-next': 'next', 'p-last': 'last' };
for (const [id, cmd] of Object.entries(commands)) $(id).addEventListener('click', () => send(cmd));
addEventListener('keydown', (e) => {
  const map = { ArrowRight: 'next', PageDown: 'next', ' ': 'next', ArrowLeft: 'prev', PageUp: 'prev', Backspace: 'prev', Home: 'first', End: 'last' };
  if (!map[e.key] || !deck || e.target.tagName === 'BUTTON') return;
  e.preventDefault();
  send(map[e.key]);
});

channel.postMessage({ type: 'hello' });
addEventListener('pagehide', () => channel.postMessage({ type: 'bye' }));
render();
window.presenter = { get index() { return index; }, timer }; // for tests
