# T6 e2e reliability: test report (tester)

PR #9, developer head da5e400. Tester added: `tests/unit/t6-reliability.tester.test.js` (6 cases) and `docs/tasks/t_3a6c6a53/tester/run_ac3.sh` (harness; in my sandbox I ran the same commands one at a time because the foreground limit is 10 min).

## Cases

| Case | Result |
|---|---|
| AC2: no `waitForTimeout` outside the 2 documented observation windows (grep + unit test) | PASS. Left: `viewer.js:60` (sampling interval of the measurement) and `presenter.spec.js:141` (negative 2.2 s clock check). `fixture-media.tester.spec.js` has 3 older sleeps, left alone as allowed. 17 sleep lines removed vs main. |
| No retries, no new skip as a mask | PASS. `retries: 0`. The only skip added vs main is the sanctioned notes-on-every-slide one. |
| Decision 3: gif.spec asserts `fixture-media.pptx` among detected decks | PASS (`toContain('fixture-media.pptx')`, gif.spec.js:18) |
| Decision 4: notes test skips with a reason when no empty-notes slide | PASS (skip with reason; IES has 14/16 so it still runs, confirmed in the drive runs) |
| AC1 instrumentation: CI prints per-project stats | PASS (step `e2e stats per project`, firefox/chromium/chrome) |
| `src/gifFix.js` unchanged, no `src/*` change | PASS (`git diff c108163 --stat -- src` is empty) |
| AC3, Firefox, no drive, 3 runs in a row, `--workers=2` | PASS: 55 passed / 5 skipped / 0 failed, three times (149 s, 136 s, 138 s) |
| AC3, Firefox, with drive, `--workers=1 --grep-invert "large deck\|speaker notes in the presenter"`, 3 runs | PASS: 57 passed / 0 skipped / 0 failed, three times (about 5.0 min each). IES GIF slides 3,4,7,8 and fixture slide 2: no frozen GIF. |
| Large deck and presenter-notes tests (needs the 85 MB deck in Firefox) | NOT RUN by me (sandbox 3 GB; owner decision). Accepted on the developer's 3 runs: 60 passed / 0 failed, displaying gap 201-299 ms. |
| AC4: CI job duration | PASS: `ci` job 6 min 10 s (limit 10, `timeout-minutes: 10`) |

## Commands

- `npm run lint` (clean), `npm test` (9 files, 66 tests passed incl. my 6), `npm run build` (ok)
- `env -u INTERPOINT_TEST_DATA npx playwright test --project=firefox --workers=2` x3
- `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1 --grep-invert "large deck|speaker notes in the presenter"` x3
- TMPDIR=$HOME/tmp (the sandbox /tmp is a full 512 MB tmpfs).

## AC1 (3 green CI runs on different commits)

Runs on this branch at the time of testing: only 1, run 48205250360 on da5e400, success, with log lines
`e2e stats firefox: expected 55, unexpected 0, flaky 0, skipped 5`, `chromium: expected 55, unexpected 0, flaky 0, skipped 5`, `chrome: expected 1, unexpected 0, flaky 0, skipped 0`.
My push adds a run on the final head (see the verdict). Per the coordinator note, fewer than 3 green runs on T6 alone is not a fail; the remaining runs are tracked on the next PRs. The stats line is present and correct on every run that exists.

## Uncovered criteria

- AC1 count (needs 3 runs; fewer exist; see above).
- Large deck / presenter-notes in Firefox: not reproducible in my sandbox (accepted by owner).

## Observations on the handoff

- With the default worker count, my 10-core / 3 GB sandbox ran 5 Firefox workers at once and 10 tests failed (timeouts, e.g. animation.pptx parity 43 s, notes-links 59 s). The same files pass with `--workers=2` (CI's value). That is memory pressure in the sandbox, not a test fault, but the OWNER_GUIDE could tell small machines to pass `--workers=2`.
- The handoff did not mention that the full suite without a drive takes about 2.3 min with 2 workers and about 5 min with the drive at 1 worker, which exceeds a 10 min tool limit if the three runs are chained.
