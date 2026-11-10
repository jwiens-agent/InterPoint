import { describe, it, expect } from 'vitest';
import { checkFile } from '../../src/validate.js';
import { injectBridge } from '../../src/bridge.js';

const f = (parts, name) => new File(parts, name);
describe('checkFile', () => {
  it('accepts a ZIP-signature pptx', async () => {
    expect(await checkFile(f([new Uint8Array([0x50, 0x4b, 3, 4, 0])], 'a.PPTX'))).toBeNull();
  });
  it('rejects wrong extension', async () => {
    expect(await checkFile(f(['x'], 'a.pdf'))).toMatch(/not a \.pptx/);
  });
  it('rejects empty file', async () => {
    expect(await checkFile(f([], 'a.pptx'))).toMatch(/empty/);
  });
  it('rejects non-zip content', async () => {
    expect(await checkFile(f(['hello world'], 'a.pptx'))).toMatch(/not a valid/);
  });
});
describe('injectBridge', () => {
  it('inserts before the last </body>', () => {
    const out = injectBridge('<html><body>x</body></html>');
    expect(out.indexOf('<script>')).toBeLessThan(out.lastIndexOf('</body>'));
  });
  it('appends when there is no body', () => {
    expect(injectBridge('<p>x</p>')).toContain('<script>');
  });
});

describe('injectBridge token', () => {
  it('stamps the bridge with the deck token, safely quoted', () => {
    const out = injectBridge('<body></body>', 'abc-123');
    expect(out).toContain('var TOKEN="abc-123";');
    expect(out).toContain("token:TOKEN");
  });
  it('different decks get different tokens in their bridges', () => {
    expect(injectBridge('<body></body>', 'a')).not.toBe(injectBridge('<body></body>', 'b'));
  });
});
