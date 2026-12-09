// Tester checks for T6 round 1, item 2: the deckInfo disk cache is private, per run and removed afterwards.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const node = (code, env = {}) => {
  const e = { ...process.env, ...env };
  if (!('INTERPOINT_DECKINFO_DIR' in env)) delete e.INTERPOINT_DECKINFO_DIR;
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: e, encoding: 'utf8' });
};
const deck = join(process.cwd(), 'corpus/fixture-media.pptx');
const useDeckInfo = `import { deckInfo } from './tests/support/deckInfo.js'; console.log(JSON.stringify(deckInfo(${JSON.stringify(deck)})));`;
const modeOf = (p) => (statSync(p).mode & 0o777).toString(8);

describe('T6 round 1: private per-run deckInfo cache', () => {
  it('without INTERPOINT_DECKINFO_DIR nothing is written to tmp (memory only)', () => {
    const before = new Set(readdirSync(tmpdir()));
    const r = node(useDeckInfo);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).visible).toBeGreaterThan(0);
    const added = readdirSync(tmpdir()).filter((f) => !before.has(f) && /deckinfo|interpoint/i.test(f));
    expect(added).toEqual([]);
  });

  it('with the variable set, cache files are mode 0600 and a second process reads the same result', () => {
    const dir = mkdtempSync(join(tmpdir(), 'interpoint-deckinfo-t-'));
    try {
      const a = node(useDeckInfo, { INTERPOINT_DECKINFO_DIR: dir });
      const files = readdirSync(dir);
      expect(files.length).toBe(1);
      expect(modeOf(join(dir, files[0]))).toBe('600');
      const b = node(useDeckInfo, { INTERPOINT_DECKINFO_DIR: dir });
      expect(b.stdout).toBe(a.stdout);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the config creates a 0700 interpoint-deckinfo-* dir and the global teardown removes it', () => {
    const r = node(`await import('./playwright.config.js'); console.log(process.env.INTERPOINT_DECKINFO_DIR);`);
    expect(r.status).toBe(0);
    const dir = r.stdout.trim();
    try {
      expect(dir).toMatch(/interpoint-deckinfo-[A-Za-z0-9]+$/);
      expect(modeOf(dir)).toBe('700');
      const t = node(`const m = await import('./tests/support/globalTeardown.js'); m.default();`, { INTERPOINT_DECKINFO_DIR: dir });
      expect(t.status).toBe(0);
      expect(existsSync(dir)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the config keeps an existing INTERPOINT_DECKINFO_DIR (workers inherit it)', () => {
    const r = node(`await import('./playwright.config.js'); console.log(process.env.INTERPOINT_DECKINFO_DIR);`, { INTERPOINT_DECKINFO_DIR: '/x/inherited' });
    expect(r.stdout.trim()).toBe('/x/inherited');
  });
});
