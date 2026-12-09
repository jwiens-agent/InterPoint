# T10 test report (tester, card t_fa1f2203, PR #13)

Developer head 5f64ebd; my commit adds only `tests/unit/frame.tester.test.js` and this report.

## Results
| Case | Result |
|---|---|
| AC1 existing e2e incl. parity ≤0.2 %, sandbox checks: CI log on 5f64ebd (run 48239766595): Firefox 60 passed, Chromium 60 passed, Chrome GIF guard 1 passed | PASS |
| AC1 local, `npx playwright test --project=firefox --workers=2` / `--project=chromium --workers=2` | 60 passed, 5 skipped each: PASS |
| AC2 `media.spec.js` (5 cases: stage, thumbnails, presenter blob: pictures + GIF animates, no converted html in app page + sandbox attrs, loader single message from parent only) | PASS, Firefox and Chromium, CI and local |
| AC3 developer `frame.test.js` + `presenter.test.js` | PASS |
| AC3 my `frame.tester.test.js`, 9 cases: forged message from non-parent (and it does not use up the one slot), second message ignored, non-Blob media (string, object, ArrayBuffer, null), non-UUID / non-v4 / non-string keys (even mixed with valid), plain-object media / non-string html / non-object messages, placeholder with no media left unchanged with no URL made, case-insensitive match, no evaluation of a script payload, loader has no eval/Function | 9/9 PASS |
| Full unit suite | 17 files, 174 passed, 1 skipped (175) |
| `npm run lint`, `npm run build` | clean, OK |
| AC4 IES deck in Firefox, `INTERPOINT_TEST_DATA=... --workers=1 --grep-invert "large deck\|speaker notes in the presenter"` | 62 passed. The drive was readable in my sandbox. |
| AC4 frame-gap numbers | Not re-measured (owner decision). Developer's three drive runs: gap 50/33/33 ms vs 279/317/183 ms before (limit 3000 ms); usable 373/325/340 ms vs 4445/3606/3645 ms. |
| AC5 / rule G owner check O1 | PENDING (owner). Not a failure. |

## CI
Check `ci` on 5f64ebd: success (jobs: test/unit, e2e Firefox, e2e Chromium, e2e Chrome GIF guard).

## Notes
- Handoff counts: it says unit 166 and e2e 65 (with IES deck). I measured unit 166 with developer tests (174 with mine) and e2e 60 passed + 5 skipped without the variable. Consistent.
- Environment trap, not a bug: a stale `vite preview` from an older worktree on port 4173 made my first local run test old code (media.spec failed with data: images) because Playwright reuses an existing server. After killing it, all passed. Check port 4173 before running locally.
- Developer changed `fixture-media.tester.spec.js` (outside the listed files); it is an assertion update (blob: audio src) and passes.
