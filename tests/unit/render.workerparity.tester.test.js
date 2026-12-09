// Tester harness (AC1): runs main's convert.worker.js (db747fd, copied by `git show`) and this branch's worker
// with a stubbed `self`, on every corpus deck, and compares the posted 'render' messages byte for byte.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

async function runWorker(path, bytes, options) {
  const posted = [];
  globalThis.self = { postMessage: (m) => posted.push(m) };
  await import(/* @vite-ignore */ path + '?t=' + Math.random());
  globalThis.self.onmessage({ data: { id: 1, kind: 'render', bytes: bytes.buffer.slice(0), options } });
  const { ms, ...m } = posted[0];
  return m;
}
const decks = readdirSync('corpus').filter((f) => f.endsWith('.pptx')).sort();
describe('AC1 worker output on main vs branch (inline)', () => {
  for (const f of decks) for (const options of [undefined, {}]) {
    it(`${f} options=${JSON.stringify(options)}`, async () => {
      const b = new Uint8Array(readFileSync(`corpus/${f}`));
      const a = await runWorker('/' + process.cwd().slice(1) + '/docs/tasks/t_269a7650/tester/main.worker.js', b, options);
      const n = await runWorker('/' + process.cwd().slice(1) + '/src/convert.worker.js', b, options);
      expect(a.ok).toBe(true);
      expect(JSON.stringify(n)).toBe(JSON.stringify(a));
    });
  }
});
