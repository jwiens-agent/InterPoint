# T9 TEST_REPORT (tester, card t_269a7650, PR #12)

Developer head tested: 5e835db (branch based on main db747fd; origin/main has since moved on with T7's README only).

## Results
| Case | Result |
|---|---|
| AC1 developer test: renderDeck inline == pre-T9 pipeline, 6 corpus decks | pass |
| AC1 independent: `tests/unit/render.workerparity.tester.test.js` runs main's `convert.worker.js` (db747fd, copy at `docs/tasks/t_269a7650/tester/main.worker.js`) and the branch worker with a stubbed `self`, 6 decks x (options undefined, `{}`): posted messages byte-identical as JSON | pass (12/12) |
| AC2 separate, per deck (developer tests, 6 decks) | pass |
| AC2 edge: unique valid ids, differ per call; per-slide mediaIds match own HTML; fixture-media ids all known | pass |
| inline result has no media fields/placeholders; non-pptx bytes throw both modes | pass |
| no media deck, same image on two slides, EMF/WMF via builder, convertMetafiles:false (developer) | pass |
| worker separate mode: media are ArrayBuffers, all in transfer list, no duplicates, no data: media left | pass |
| worker inline: no media, empty transfer list; bad mode -> `{ok:false}` | pass |
| gifFix opt-in: unknown/empty gifMediaIds leaves placeholder; known id rewritten; data URI still rewritten | pass |
| AC3 `git diff db747fd -- tests/unit/gifFix.test.js`: 0 removed lines, 19 added | pass |
| IES deck in place (`INTERPOINT_TEST_DATA`) via render.test.js | pass (22 passed, 0 skipped, read in place) |

## Commands
- `npx vitest run tests/unit/render.workerparity.tester.test.js` -> 12 passed
- `npx vitest run tests/unit/render.tester.test.js` -> 11 passed
- Full: `npm run lint` clean; `npm test --silent` 15 files, 147 passed, 1 skipped; `npm run build` ok; `npx playwright test --project=firefox --workers=2` 55 passed, 5 skipped.
- Note: the `git diff origin/main` in the card shows README/T7 doc deletions only because origin/main moved after the branch point; compared to the merge base db747fd the diff is exactly the T9 files.

## Coverage of criteria
AC1-AC4 all covered. No uncovered criteria.

## Handoff notes
- Handoff was accurate; counts (124+1 / 55+5) matched on the developer head. With my files: 147+1.
- Vitest only includes `tests/unit/**`, so the harness lives there, not under docs/.../tester/ (which holds just the main worker copy).
- Worker transfer in 'separate' mode now has a stub-`self` test; a real-browser Worker run is not done (UI unchanged, T10/T11).
