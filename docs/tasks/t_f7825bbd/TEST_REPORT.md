# T4 test report (tester, card t_f7825bbd)

Reviewed developer head 25424da. Added only `tests/e2e/fixture-media.tester.spec.js` (3 tests) and this report. No application code changed.

| # | Case | Result |
|---|------|--------|
| 1 | `npm test`: 8 files, 60 tests (10 in fixtures.test.js) | PASS |
| 2 | Generator run twice: `shasum corpus/fixture-media.pptx` = 131f03d4... before and after both runs; `git status` clean | PASS |
| 3 | AC4 size: 22,237 bytes (< 204,800) | PASS |
| 4 | `logs/baseline.json`: 7 rows, IES row kept (16 slides, external), fixture-media row (6 slides, corpus) | PASS |
| 5 | `npm run lint` clean | PASS |
| 6 | Full Firefox e2e locally: 51 passed, 3 skipped (48 developer + my 3); notes-panel and presenter "notes follow the slide" tests show a tick, not skipped | PASS |
| 7 | Tester spec, Firefox and Chromium: hidden slide excluded (`Slide 1 of 5`, last is `Slide 5 of 5`) | PASS |
| 8 | Tester spec, both browsers: slide 2 GIF animates (viewer screenshots alternate red/blue over ~1 s) | PASS |
| 9 | Tester spec, both browsers: slide 4 viewer frame has one `<audio src="data:audio/wav...">` | PASS |

Commands: `npm ci`, `npm run lint`, `npm test`, `npm run fixtures` (twice), `PLAYWRIGHT_BROWSERS_PATH=/opt/pw npx playwright test --project=firefox`, and the tester spec with `--project=firefox|chromium --workers=1`.

AC2/AC3 exact-head CI result: see the final section.

## Handoff notes
- Case 13 says the counter reads `1 / 5`. The app shows `Slide 1 of 5`. Content is right, wording is stale.
- Case 13 says slide 4's audio needs inspection in the sandboxed frame. Playwright reaches it with `frameLocator('#viewer')`.
- Not run: full e2e with `INTERPOINT_TEST_DATA` (no need for T4).

## Uncovered criteria
None.
