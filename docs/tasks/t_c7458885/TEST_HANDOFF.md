# T3 test handoff

Branch `feat/t3-test-data`. Drive deck: `/Volumes/Samsung USB/hermes/data/InterPoint/IES-ASHRAE 209 Presentation_11.13.2026.pptx` (read in place; never copy it).

## Setup

```
npm ci
npx playwright install firefox chromium   # if extraction hangs, unzip the download manually into the browser cache
npm run lint && npm test && npm run build
```
Expected: lint clean, `Tests 50 passed (50)`, build OK.

## Test cases

| # | AC | Command | Expected |
|---|----|---------|----------|
| 1 | AC1 | `grep -rn "IES-" tests scripts` | no output |
| 2 | AC2 | `env -u INTERPOINT_TEST_DATA npx playwright test --project=firefox` | `5 skipped`, `44 passed`; output has `[test-data] INTERPOINT_TEST_DATA not set — skipping tests that need external decks`. Skips: notes panel, presenter notes, gif, `import + navigate external decks (INTERPOINT_TEST_DATA)`, `assembled output matches Phase 1 output: external decks (INTERPOINT_TEST_DATA)` |
| 3 | AC2 | `INTERPOINT_TEST_DATA=/nope npx playwright test --project=firefox` | same counts; line says `INTERPOINT_TEST_DATA folder not found: /nope — skipping …` |
| 4 | AC3 | `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1` | `1 skipped` (gif.spec.js, firefox project), `48 passed`; IES import + navigate (16 slides), notes panel, presenter notes, parity (`GIF slides skipped, review manually: 3, 4, 7, 8`), large deck (`worst frame gap converting 17 ms, displaying 515 ms`) |
| 5 | AC4 | `env -u INTERPOINT_TEST_DATA npm run bench`; then with the variable | without: 5 corpus rows, `source: corpus`; with: also IES row `slides: 16`, `source: external`. `git status` shows no `.pptx`; `find . -name "*.pptx" -not -path "./node_modules/*" -not -path "./vendor/*"` lists only `corpus/` decks. Restore `logs/baseline.json` afterwards if you do not want timing churn (`git checkout logs/baseline.json`) |
| 6 | AC5 | CI log of both Firefox and Chromium steps at the final head | contains `[test-data] INTERPOINT_TEST_DATA not set — skipping tests that need external decks`; `ci` job green |

## Edge cases

- `._*` files in the data folder are ignored (`externalDecks()`).
- Do not run the drive case with many workers: the 81 MB deck can crash Firefox ("Page crashed") on a small machine. Use `--workers=1` (passes). Not a product bug found; memory contention.
- Verify the slide-count test would fail on a wrong count: `expect(n).toBe(visibleSlides(deck.path))` in `viewer.spec.js`.

## Full suite

`npm test` → 50 passed. Playwright Firefox, unset: 44 passed, 5 skipped (49 tests). Set: 48 passed, 1 skipped.
