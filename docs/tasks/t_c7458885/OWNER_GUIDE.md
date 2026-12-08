# T3 — External test data and the stale baseline (owner guide)

## Run it (from the repo root, Firefox)

Without the external decks (this is what CI does):

```
unset INTERPOINT_TEST_DATA
npx playwright test --project=firefox
```

With the IES deck, read in place from the external drive:

```
INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1
```

Use `--workers=1` with the drive: the 81 MB IES deck makes Firefox crash with "Page crashed" when several workers load it at once on a small machine. CI never has the deck, so CI is unaffected.

Benchmark: `npm run bench` (add the same variable to include the IES deck).

## What changed and why

Tests and `npm run bench` used to look for the IES deck inside `corpus/`, where it never is, and the slide-count check compared with a committed `logs/baseline.json` that went stale. Now:

- `tests/support/testData.js` finds decks in `corpus/` plus the folder named by `INTERPOINT_TEST_DATA`. There is no default path. It ignores macOS `._*` files.
- When the variable is unset (or the folder is missing) it prints one `[test-data] …` line per process, and external-deck tests skip. The Playwright list reporter hides skip reasons, so this line is how the reason reaches the CI log.
- The slide-count check is now "the player's count equals the non-hidden slide count the library computes in Node", not "≤ baseline".
- `scripts/bench.mjs` covers corpus + external decks and adds a `source` column. `logs/baseline.json` was regenerated with the drive attached (IES = 16 slides).
- `gif.spec.js` takes its deck from the helper and skips outside the `chromium` project (T5 restructures it).

## Manual checks

1. `grep -rn "IES-" tests scripts` → no output.
2. Unset variable, Firefox run → `44 passed, 5 skipped`, and `[test-data] INTERPOINT_TEST_DATA not set — skipping tests that need external decks` in the output.
3. `INTERPOINT_TEST_DATA=/nope` → same counts; the line says `folder not found: /nope`.
4. With the drive path (`--workers=1`) → `48 passed, 1 skipped` (the GIF spec, which needs the chromium project). The output shows `GIF slides skipped, review manually: 3, 4, 7, 8` and `large deck: IES-ASHRAE 209 Presentation_11.13.2026.pptx (81.0 MB, external)` with worst frame gap converting 17 ms, displaying 515 ms (the page stays responsive).
5. `npm run bench` with and without the variable → IES row (16 slides) only with it; `git status` shows no `.pptx`.

## Files worth reading (in order)

1. `tests/support/testData.js` — the helper.
2. `tests/e2e/viewer.spec.js` — import + navigate over all decks, count check, large-deck test.
3. `tests/e2e/assembler-parity.spec.js`, `notes-links.spec.js`, `presenter.spec.js`, `gif.spec.js` — switched to the helper.
4. `scripts/bench.mjs`, `logs/baseline.json`.

## Limits

- Chromium with the external deck was not run locally (Firefox is the verified browser; CI covers both without the deck).
- The GIF animation check still only runs on a machine with real Google Chrome and the deck.
- The full suite with the IES deck can fail with "Page crashed" if run with many parallel workers on a low-memory machine; use `--workers=1`.
