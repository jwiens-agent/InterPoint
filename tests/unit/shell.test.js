import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { convert } from '../../vendor/PPTX2HTML/src/index.js';
describe('library smoke', () => {
  it('converts the sample deck', () => {
    const { html, presentation } = convert(new Uint8Array(readFileSync('corpus/sample.pptx')));
    expect(html).toContain('<html');
    expect(presentation.slides.length).toBeGreaterThan(0);
  });
});
