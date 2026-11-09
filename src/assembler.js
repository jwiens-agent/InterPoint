// Deck assembler: an ordered list of slide records -> one standalone HTML document.
// Order of `slides` is the presentation order; HTML sections and player entries are
// always built from the same list, so they cannot drift apart (single source of truth).
import { escapeXml } from '../vendor/PPTX2HTML/src/util/xml.js';

const LIST_CSS = `
body.pp-body{margin:0;background:#3a3a3a;font-family:system-ui,sans-serif}
.pp-list .pp-slide{margin:24px auto;box-shadow:0 2px 12px rgba(0,0,0,.4)}
`;

function jsonScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/**
 * Split the library's renderSlides() output into slide records.
 * @returns {{slides: {html: string, player: object}[], css: string, deck: object}}
 */
export function toSlideRecords({ slides, css, data }) {
  if (slides.length !== data.slides.length) throw new Error('slides and player data differ in length');
  const { slides: entries, ...deck } = data; // width, height, show, customShows
  return { slides: slides.map((html, i) => ({ html, player: entries[i] })), css, deck };
}

/**
 * @param {object} p
 * @param {{html: string, player: object}[]} p.slides ordered slide records
 * @param {string} p.css shared stylesheet(s)
 * @param {object} p.deck {width, height, show?, customShows?}
 * @param {string} p.playerSource runtime player script
 * @param {string} [p.title]
 * @param {'deck'|'list'} [p.mode]
 * @param {string} [p.lang]
 * @param {string} [p.extraCss]
 * @param {string} [p.extraBody] markup placed before </body> (e.g. the bridge script)
 */
export function assembleDeck({ slides, css, deck, playerSource, title = 'Presentation', mode = 'deck', lang = 'en', extraCss = '', extraBody = '' }) {
  const data = { ...deck, slides: slides.map((s) => s.player) };
  const sections = slides.map((s) => s.html).join('\n');
  const tail = extraBody ? `${extraBody}\n` : '';
  const body = `<div class="pp-deck pp-${mode}" data-width="${deck.width}" data-height="${deck.height}">${sections}</div>`;
  return `<!DOCTYPE html>
<html lang="${escapeXml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="PPTX2HTML">
<title>${escapeXml(title)}</title>
<style>${css}${LIST_CSS}${extraCss}</style>
</head>
<body class="pp-body">
${body}
<script type="application/json" id="pp-data">${jsonScript(data)}</script>
<script>${playerSource}
</script>
${tail}</body>
</html>
`;
}
