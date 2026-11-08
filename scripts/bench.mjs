// Baseline: conversion time + output size for each corpus deck (Node, main thread).
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { convert } from '../vendor/PPTX2HTML/src/index.js';
const rows = [];
for (const f of readdirSync('corpus').filter((n) => /\.(pptx|ppsx|potx)$/.test(n))) {
  const bytes = readFileSync(`corpus/${f}`);
  const t0 = performance.now();
  const { html, presentation, diagnostics } = convert(new Uint8Array(bytes), { mode: 'deck' });
  rows.push({ file: f, inputKB: +(statSync(`corpus/${f}`).size / 1024).toFixed(1),
    slides: presentation.slides.length, outputKB: +(html.length / 1024).toFixed(1),
    ms: +(performance.now() - t0).toFixed(0), diagnostics: diagnostics.length });
}
console.table(rows);
writeFileSync('logs/baseline.json', JSON.stringify(rows, null, 2));
