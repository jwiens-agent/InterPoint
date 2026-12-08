// Test decks: the small library samples in corpus/ plus large or private decks (the IES deck)
// that live outside the repo, in the folder named by INTERPOINT_TEST_DATA (PLAN rule D, SPEC §6).
// There is deliberately no default path. When the variable is unset or the folder is missing,
// external decks are simply absent and skipReason() says why. Never copy external decks into the repo.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DECK = /\.(pptx|ppsx|potx)$/i;
const CORPUS = 'corpus';

export const dataDir = () => process.env.INTERPOINT_TEST_DATA || '';

/** Why external-deck tests must skip, or '' when the folder is usable. */
export function skipReason() {
  const dir = dataDir();
  if (!dir) return 'INTERPOINT_TEST_DATA not set — skipping tests that need external decks';
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return `INTERPOINT_TEST_DATA folder not found: ${dir} — skipping tests that need external decks`;
  }
  return '';
}

// One line per process. The Playwright list reporter does not print test.skip reasons, so this
// stdout line is how the reason reaches the CI log (each process prints it once).
if (!globalThis.__interpointTestDataLogged) {
  globalThis.__interpointTestDataLogged = true;
  const reason = skipReason();
  console.log(reason ? `[test-data] ${reason}` : `[test-data] INTERPOINT_TEST_DATA=${dataDir()}`);
}

const list = (dir, external) =>
  readdirSync(dir)
    .filter((n) => !n.startsWith('._') && DECK.test(n))
    .sort()
    .map((name) => ({ name, path: join(dir, name), external }));

/** Decks in corpus/. */
export const corpusDecks = () => list(CORPUS, false);

/** Decks in INTERPOINT_TEST_DATA (ignores macOS ._* files); [] when unusable. */
export const externalDecks = () => (skipReason() ? [] : list(dataDir(), true));

/** corpus + external decks as {name, path, external}. */
export const allDecks = () => [...corpusDecks(), ...externalDecks()];

export const sizeOf = (deck) => statSync(deck.path).size;
