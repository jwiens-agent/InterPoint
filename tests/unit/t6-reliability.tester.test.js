// Tester checks for T6 (e2e reliability): the structural guarantees that cannot be seen from a green run.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const specs = readdirSync('tests/e2e').filter((f) => f.endsWith('.spec.js') && !f.includes('.tester.'));
const src = (f) => readFileSync(f, 'utf8');
const code = (f) => src(f).split('\n').filter((l) => !l.trim().startsWith('//'));

describe('T6 reliability', () => {
  it('AC2: no fixed sleep outside the two documented observation windows', () => {
    const hits = [];
    for (const f of [...specs.map((s) => `tests/e2e/${s}`), 'tests/support/viewer.js', 'tests/support/deckInfo.js']) {
      code(f).forEach((l, i) => { if (/waitForTimeout\(/.test(l)) hits.push(`${f}:${l.trim()}`); });
    }
    // allowed: the sampling interval inside viewer.js and the negative 2.2 s clock check in presenter.spec.js
    expect(hits.filter((h) => !/sampling interval|negative check/.test(h))).toEqual([]);
    expect(hits.length).toBeLessThanOrEqual(2);
  });

  it('no retries and no new skips were added as masks', () => {
    expect(src('playwright.config.js')).toMatch(/retries:\s*0/);
    const skips = specs.flatMap((s) => code(`tests/e2e/${s}`).filter((l) => /test\.(skip|fixme)\(|\.skip\(/.test(l)).map((l) => `${s}:${l.trim()}`));
    // allowed skips (haveChrome one pre-exists on main): missing INTERPOINT_TEST_DATA, no external decks, and the notes-on-every-slide case (carried decision 4)
    for (const s of skips) expect(s).toMatch(/INTERPOINT|external|testData|notes on every slide|data|haveChrome|!deck/i);
  });

  it('carried decision 3: gif.spec asserts fixture-media.pptx is among the detected decks', () => {
    expect(src('tests/e2e/gif.spec.js')).toMatch(/toContain\('fixture-media\.pptx'\)/);
  });

  it('carried decision 4: notes test skips with a reason when no slide has empty notes', () => {
    expect(src('tests/e2e/notes-links.spec.js')).toMatch(/test\.skip\([^)]*some\(\(n\) => !n\)[^)]*notes on every slide/s);
  });

  it('AC1: CI prints per-project stats for firefox, chromium and chrome', () => {
    const ci = src('.github/workflows/ci.yml');
    expect(ci).toMatch(/for p in firefox chromium chrome/);
    expect(ci).toMatch(/unexpected \$\{s\.unexpected\}, flaky \$\{s\.flaky\}/);
    expect(ci).toMatch(/timeout-minutes:\s*10/);
  });

  it('serial runs with external data; src/gifFix.js untouched is checked by git diff in the report', () => {
    expect(src('playwright.config.js')).toMatch(/INTERPOINT_TEST_DATA \? 1/);
  });
});
