# Test report: T7 README (card t_1d9e7695, PR #10)

Fresh clone of `docs/t7-readme` at 0bfd2c2, Node v26.13.1, 3 GB-class sandbox. Heavy IES tests excluded with `--grep-invert "large deck|speaker notes in the presenter"` (owner decision).

## AC1: README followed from a fresh clone
| Step | Command | Result |
|---|---|---|
| Install | `npm ci`, `npx playwright install firefox chromium` | PASS |
| Unit | `npm test` | PASS, 10 files, 70 tests |
| Firefox e2e, variable unset | `npm run e2e:firefox -- --workers=2 --grep-invert ...` | PASS, 53 passed, 4 skipped; `[test-data] ... not set` skip reason printed |
| Firefox e2e, variable set, README's `--workers=2` | same with `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"` | **FAIL**, 55 passed, 2 failed: `gif.spec.js:22` (IES external) `locator.screenshot: Page crashed`; `viewer.spec.js:24` (IES external) |
| Firefox e2e, variable set, no `--workers` flag (config uses 1 worker) | `npm run e2e:firefox -- --grep-invert ...` | PASS, 57 passed |

**Failure cause (README defect):** the "Small machines: add `--workers=2`" bullet is unconditional. A CLI `--workers` overrides the config's single worker when `INTERPOINT_TEST_DATA` is set, so two Firefox workers hold the 82 MB IES deck and the page crashes. A reader on a small machine who follows both sections hits this. Fix: say that `--workers=2` is for runs without the variable, and that with the variable you must not pass `--workers` (the config already uses 1).

## AC2: commands exist
All `npm run` names in the README (dev, build, preview, lint, format, e2e, e2e:firefox, e2e:chromium, bench, fixtures) and `npm test`/`npm ci` exist in package.json scripts. `npx playwright test --project=chrome` matches project `chrome` in playwright.config.js; `E2E_DEV` is read there. `engines.node` is `>=22.12`. `grep -c "Playwright (Chromium" README.md` = 0. All linked files exist. PASS.

## Not run
`npm run bench` and `npm run fixtures` (not run, to keep logs/baseline.json untouched); Chrome guard (no Google Chrome in sandbox); CI (docs-only, none expected).

## Handoff notes
Handoff step 4 ("one worker") omits that `--workers=2` must be dropped there; it matches the README defect above.

Verdict: FAIL on AC1 (one README step does not work as written).

## Round 2 (head 02eb9eb): re-test after the --workers fix

Fresh clone of docs/t7-readme in the sandbox home, followed README as written.

| Step | Result |
|---|---|
| `npm ci`, `npx playwright install firefox chromium` | PASS |
| `npm test` | PASS, 70 passed |
| `npm run e2e:firefox -- --workers=2 --grep-invert "large deck\|speaker notes in the presenter"`, variable unset | PASS, 53 passed, 4 skipped |
| Same without `--workers`, `INTERPOINT_TEST_DATA` set | PASS, 57 passed (`[test-data]` line printed) |
| README says `--workers=2` only without the variable | PASS (README.md line 46) |
| AC2: every `npm run` name exists in package.json; `grep -c "Playwright (Chromium" README.md` is 0 | PASS |

Full suite: `npm test` 70 passed. No CI expected (docs-only), none run. All acceptance criteria covered by the steps above. Not run: `npm run bench`, `npm run fixtures`, Chrome guard (no Google Chrome in the sandbox).
