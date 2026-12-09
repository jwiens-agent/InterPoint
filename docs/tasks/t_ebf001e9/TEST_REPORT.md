# T5 TEST REPORT (tester, card t_ebf001e9, PR #8, developer head 0e6ebcf)

Verdict: **BLOCKED (transient / environment)** — everything verifiable passed, but the two drive checks that
need a crash-free Firefox on the 81 MB IES deck could not be reproduced in the tester sandbox.
No application code or tests were changed. No new test files were needed (all handoff cases are covered by the
developer's specs; I re-ran them).

## Results
| # | Case | Result | Evidence |
|---|------|--------|----------|
| 1 AC1 | Coverage table rows pass in firefox + chromium | PASS | CI run 48186565513 (head 0e6ebcf), job `ci` success: Firefox 54 passed/5 skipped, Chromium 54/5; my local runs identical (`test-results/{firefox,chromium}.json` stats expected 54, skipped 5, unexpected 0, flaky 0) |
| 2 | Per-project output paths | PASS | after firefox+chromium+chrome runs: `playwright-report/{firefox,chromium,chrome}/`, `test-results/{firefox,chromium,chrome}.json` all exist, none overwritten |
| 3 | Upload step covers all | PASS (read ci.yml; upload step skipped on green run) | |
| 4,5 | errors.spec.js | PASS | in the 54 |
| 6 AC2 | Fixture GIF animates | PASS | `fixture-media.pptx: GIF slides 2, frozen: none` in CI (both) and local drive run |
| 8 AC2 | IES GIF slides 3,4,7,8 animate (Firefox, --workers=1) | PASS | local: `IES-...pptx: GIF slides 3,4,7,8, frozen: none` |
| 10 | IES notes panel (external) | PASS | `notes-links.spec.js:26 speaker notes (external)` passed on drive |
| 10b | IES presenter notes (external) | ACCEPTED | not reproduced by tester (sandbox memory); accepted on developer evidence per owner (run 1156: 59 passed) |
| 9 AC1 | IES large-deck gaps (<1000/<3000 ms) | ACCEPTED | not reproduced by tester (sandbox memory; crash also on origin/main); accepted on developer evidence per owner (17 ms converting / 250 ms displaying) |
| 11 AC3 | chrome project green in CI | PASS | step `e2e Chrome GIF guard` `1 passed`; locally skipped (no Chrome) |
| 12 AC3 | Throwaway run | PASS (verified) | run 48185164512 on `throwaway/t5-gif-guard` (still exists, 108075b); diff vs feat branch is only the disabled `unfreezeGifs` in src/convert.worker.js, a push trigger in ci.yml and the removed header comment; chrome step passed with fix off => guard NOT effective in CI, T10 needs owner O1 (rule G) |
| 13 AC4 | `git diff origin/main -- src/gifFix.js` | PASS | empty (also `git diff origin/main -- src` empty) |
| 14 AC5 | CI green on exact head | PASS for 0e6ebcf | ci success; 5m08s |

Local gate: `npm run lint`, `npm test` (8 files, 60 tests), `npm run build` all pass.

## Drive run (Firefox, --workers=1, INTERPOINT_TEST_DATA=/Volumes/Samsung USB/hermes/data/InterPoint)
57 passed, 2 failed: `presenter.spec.js:110 speaker notes in the presenter (external): IES` and
`viewer.spec.js:92 large deck conversion does not freeze the page`, both `Error: Page crashed`.
Re-ran alone, with TMPDIR on the repo mount and on /dev/shm: same crash. Control: the same large-deck test on a
detached worktree of `origin/main` (2f6f26d, test untouched by T5) crashes identically, so the crash is not caused by T5.
Cause is the tester sandbox: cgroup memory limit 3 GB (task says 6 GB), `/tmp` tmpfs 98% full and `/var/tmp` 100% full
with other sessions' files (cannot be cleaned: deletes blocked). The developer's sandbox passed 59/59 per handoff.

## Needed to finish
Re-run on a sandbox with more memory/free tmp (or by the owner on the Mac):
`INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1 -g "large deck|speaker notes in the presenter"`
and confirm gaps converting < 1000 ms, displaying < 3000 ms.

## Handoff notes
- Handoff says 6 GB sandbox; mine has 3 GB cgroup, so the IES drive run is fragile; worth documenting a minimum.
- Uncovered criteria: none; every AC maps to a case above.
- Chrome project cannot run locally on Linux ARM (skips with reason): fine.

## Final verdict: PASS (owner decision, option A)
- `git diff --name-only 0e6ebcf HEAD` shows only docs/tasks/t_ebf001e9/ files (paths-ignore, no CI re-run needed).
- `ci` green on 0e6ebcf. Throwaway branch deleted with owner OK; run 48185164512 remains as evidence.
