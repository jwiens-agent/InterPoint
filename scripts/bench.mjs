// Baseline: conversion time + output size for each deck (Node, main thread): corpus/ plus the
// external decks in INTERPOINT_TEST_DATA (read in place, never copied). Without the variable only
// corpus rows are written, and testData.js prints the reason.
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { convert } from '../vendor/PPTX2HTML/src/index.js';
import { allDecks } from '../tests/support/testData.js';
const rows = [];
for (const d of allDecks()) {
  const bytes = readFileSync(d.path);
  const t0 = performance.now();
  const { html, presentation, diagnostics } = convert(new Uint8Array(bytes), { mode: 'deck' });
  rows.push({ file: d.name, source: d.external ? 'external' : 'corpus', inputKB: +(statSync(d.path).size / 1024).toFixed(1),
    slides: presentation.slides.length, outputKB: +(html.length / 1024).toFixed(1),
    ms: +(performance.now() - t0).toFixed(0), diagnostics: diagnostics.length });
}
console.table(rows);
writeFileSync('logs/baseline.json', JSON.stringify(rows, null, 2));
