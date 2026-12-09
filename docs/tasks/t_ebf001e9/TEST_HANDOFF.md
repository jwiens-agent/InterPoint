# T5 test handoff (card t_ebf001e9)

Branch `feat/t5-firefox-e2e` (PR #8, draft). Counts are for the final head. Unit: 8 files, 60 tests. Firefox e2e in CI: **54 passed, 5 skipped**. Chromium e2e in CI: **54 passed, 5 skipped**. Chrome project in CI: **1 passed**. With the drive in Firefox (`--workers=1`): **59 passed, 0 skipped**.
The 5 skips without the drive are the "external decks" placeholders of `assembler-parity`, `viewer` (import), `gif`, `notes-links` and `presenter` (notes), each printing `[test-data] INTERPOINT_TEST_DATA not set`. The IES large-deck run is not a skip: the same test runs on `sample.pptx` in CI.

## Setup

```
git fetch origin && git checkout feat/t5-firefox-e2e
npm ci
npx playwright install firefox chromium
```

Commands to run each project:

```
npx playwright test --project=firefox      # no drive
npx playwright test --project=chromium     # no drive
npx playwright test --project=chrome       # needs Google Chrome; otherwise 1 skipped test with the reason
INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1   # with the drive
```

Full local gate before a push: `npm run lint && npm test && npm run build && npx playwright test --project=firefox`.

## Test cases

| # | What | Command / input | Expected | AC |
|---|------|-----------------|----------|----|
| 1 | Coverage table complete | open `docs/E2E_COVERAGE.md`; in the CI log of the exact head find each named test in `e2e Firefox` and `e2e Chromium` | every row has a passing test in both projects; 54 passed, 5 skipped each | AC1 |
| 2 | Per-project output paths | after running firefox then chromium locally: `ls playwright-report test-results` | `playwright-report/firefox/`, `playwright-report/chromium/`, `test-results/firefox.json`, `test-results/chromium.json` all exist; JSON `stats.expected` equals 54 in each | AC1, item 1 |
| 3 | Upload covers all projects | read `.github/workflows/ci.yml` last step | `path:` lists `playwright-report/` and `test-results/*.json` | item 1 |
| 4 | Worker crash | `npx playwright test --project=firefox tests/e2e/errors.spec.js` | 2 passed. Test 1: broken worker script gives status `Could not convert "text.pptx"…`, then a valid file shows `converted in` and `Slide 1 of 8` | AC1 |
| 5 | Diagnostics panel | same file | test 2: fixture shows `Diagnostics (3)`, list contains `/ppt/media/missing.png`, panel hidden after opening `text.pptx` | AC1 |
| 6 | Fixture GIF animates | `npx playwright test --project=firefox tests/e2e/gif.spec.js`, then `--project=chromium` | 1 passed, 1 skipped (external). Log line: `fixture-media.pptx: GIF slides 2, frozen: none` | AC2 |
| 7 | Hidden-slide GIFs do not count | read `visibleGifSlides` in `tests/e2e/gif.spec.js` | same function picks the decks and the slides under test; slides with `hidden` are removed first | item 2 |
| 8 | Drive: IES GIFs | drive command above, or `... tests/e2e/gif.spec.js` | log `IES-ASHRAE 209 Presentation_11.13.2026.pptx: GIF slides 3,4,7,8, frozen: none`; test passes | AC2, item 3 |
| 9 | Drive: large deck | drive command above | log `worst frame gap converting 17 ms, displaying 250 ms` (my run); converting < 1000, displaying < 3000 | AC1 |
| 10 | Drive: notes on the IES deck | drive command above | tests `speaker notes (external): IES-…` and `speaker notes in the presenter (external): IES-…` pass in addition to the fixture ones | item 3 |
| 11 | Chrome project in CI | exact-head CI log, step `e2e Chrome GIF guard` | `1 passed` on `fixture-media.pptx` | AC3 |
| 12 | Throwaway guard check | https://github.com/jwiens-agent/InterPoint/actions/runs/48185164512 (branch `throwaway/t5-gif-guard`, `unfreezeGifs` disabled, no PR) | chrome step PASSED with the fix off: `[chrome] fixture-media.pptx: GIF slides 2, frozen: none`. So the guard does **not** catch the freeze in CI; rule G applies to T10 (owner O1). Branch must stay (not deleted) | AC3 |
| 13 | gifFix untouched | `git diff origin/main -- src/gifFix.js` | empty | AC4 |
| 14 | CI green | `gh api "repos/jwiens-agent/InterPoint/actions/runs?head_sha=<sha>"` | `ci` job finished with success on the final head. Cache-miss run took 6 min 4 s (limit 10) | AC5 |

## Edge cases and failure paths

- Chrome missing: `npx playwright test --project=chrome` in a sandbox without Chrome prints `[chrome] Google Chrome is not installed…` and reports 1 skipped (no "No tests found" error).
- Without the drive: `[test-data] INTERPOINT_TEST_DATA not set…` is printed and the external tests show as skipped.
- Folder missing: set `INTERPOINT_TEST_DATA=/nonexistent` → same skips, reason names the folder.
- Run firefox and chromium back to back: the second does not delete the first's `test-results/firefox.json` (`outputDir` is per project).
- `src/gifFix.js` and `fixture-media.tester.spec.js` are unchanged.

## Full suite

```
npm test                                      # 8 files, 60 tests
npx playwright test --project=firefox         # 54 passed, 5 skipped
npx playwright test --project=chromium        # 54 passed, 5 skipped
```

Sandbox note: if `/tmp` is full (ENOSPC), run with `TMPDIR=/var/tmp/<dir>`.
