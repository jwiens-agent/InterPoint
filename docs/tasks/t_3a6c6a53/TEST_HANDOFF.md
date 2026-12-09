# T6 — e2e reliability: test handoff (card t_3a6c6a53)

Branch `feat/t6-e2e-reliability`, PR "T6: e2e reliability" (draft). Counts below are for the final head of the branch.

## Setup
```
cd <worktree>
npm ci
npx playwright install firefox chromium
npm run build
```
Use a TMPDIR with room if /tmp is small: `export TMPDIR=$HOME/tmp; mkdir -p $TMPDIR`.
Port 4173 must be free (a leftover `vite preview` makes `CI=1` runs fail with "already used").

## Commands
- Lint / unit / build: `npm run lint`, `npm test` (expect **60 unit tests, 8 files**), `npm run build`.
- Without the drive (what CI does): `CI=1 npx playwright test --project=firefox` → expect **55 passed, 5 skipped, 0 failed**; `--project=chromium` → same **55 / 5 / 0**. The 5 skips are the data-dependent "external decks (INTERPOINT_TEST_DATA)" placeholders, each with a reason.
- With the drive: `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1` → expect **60 passed, 0 skipped** (about 5.3 min). Needs ~3 GB free memory; see "Memory" below.
- Stats of a run: `test-results/<project>.json` → `stats` (`unexpected` and `flaky` must be 0).

## Test cases
1. **AC1** (from CI logs): the last 3 consecutive `ci` runs on different PR commits are green. New step "e2e stats per project" prints `expected/unexpected/flaky/skipped` for firefox, chromium, chrome. Expect `unexpected 0, flaky 0` each. Check with `gh api "repos/jwiens-agent/InterPoint/actions/runs?branch=feat/t6-e2e-reliability"`. The PR body lists the three run URLs and SHAs.
2. **AC2** `grep -rn "waitForTimeout" tests/`: round 1: 3 left in e2e specs (the GIF sampler sleep is gone; 2 of the original 4 are the unchanged T4 tester calls in fixture-media.tester.spec.js). Originally: 4 left, each deliberate: `support/viewer.js` (sampling interval of the GIF frame sampler), `presenter.spec.js` (2.2 s negative observation: the clock must NOT advance while paused), `fixture-media.tester.spec.js` (2, tester file, untouched).
3. **AC3**: run the full Firefox suite 3x without the variable (`--workers=2`, as run_ac3.sh now does) (expect 55/5/0 each) and 3x with it plus `--workers=1 --grep-invert "large deck|speaker notes in the presenter"`. The developer's three full runs with the drive (all 60 tests incl. those two): see PR body, 60 passed / 0 failed / 0 flaky each; large-deck gap displaying 201–299 ms, converting 17–58 ms.
4. **AC4**: CI job duration ≤ 10 min (job timeout is 10).
5. `gif.spec.js`: test "the fixture deck is detected as a GIF deck" fails if `fixture-media.pptx` is not detected. Try: temporarily make `visibleGifSlides` return `[]` → that test fails (not skip).
6. `notes-links.spec.js`: an external deck whose notes are on every slide skips with reason "notes on every slide…"; IES (14 of 16 slides with notes) still runs.
7. `assembler-parity.spec.js`: each pass uses its own browser context, closed after (memory).
8. No `retries` (config still `retries: 0`), no new `test.skip` (compare `git diff main -- tests | grep skip`: only the notes skip is new, as asked in decision 4).

## Edge cases
- Drive unplugged / variable unset: external tests skip with a reason.
- `tests/support/deckInfo.js` caches deck facts only in `$INTERPOINT_DECKINFO_DIR` (set by the config to a fresh `interpoint-deckinfo-*` mkdtemp dir, mode 0700, files 0600; removed by globalTeardown). Without the variable: memory only. No fixed-name files in tmp.

## Memory (the Firefox crashes)
The IES deck needs about 2 GB in Firefox's content process, ~3 GB total with node. On a 3 GB sandbox that is on the edge. The test side was lowered (deck parsed once and cached on disk, parity passes in separate contexts, serial runs when the variable is set), not the product. In my sandbox (3 GB cgroup) one run in the middle of the work still crashed ("Target crashed") before the context-per-pass change; after it, 3/3 full runs passed.

## Round 1 (fix)
Items to verify:
1. `presenter.spec.js` "forged channel messages": the presenter page now records its own counter history; both windows must show exactly `['Slide 1 of 8', 'Slide 5 of 8']`. To see it fail: temporarily make `presenter.js` accept the forged `{type:'state', index: 99}` (local mutation, not committed).
2. deckInfo disk cache is private and per-run: `playwright.config.js` sets `INTERPOINT_DECKINFO_DIR` (mkdtemp, 0700), files are 0600, `tests/support/globalTeardown.js` removes the dir. While a run is going: `ls -ld $TMPDIR/interpoint-deckinfo-*` shows `drwx------`; after: nothing matches `interpoint-deckinfo*` in tmp.
3. Developer's runs at this head (Firefox, this machine): without drive `55 passed, 5 skipped` (2.3m); with `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"` (workers=1 from config): `60 passed (5.3m)`, large deck line "worst frame gap converting 17 ms, displaying 305 ms". No `interpoint-deckinfo*` left in tmp after either run.
4. `frozenGifSlides` needs two screenshot changes in the window (no sleep); presenter-reuse comment corrected; `run_ac3.sh` no-drive loop uses `--workers=2`.
5. AC1: the PR body lists every qualifying CI run with its stats line.
Unit suite: `npm test` → 66 passed (9 files). Lint, build clean.

## Round 1, second pass (flaky "wrong token" test)
The tester found `viewer.spec.js` "state messages from another deck (wrong token) are ignored" hung in ~10% of runs at `--workers=2`: the forged message could be dropped when the viewer frame was replaced, and the `__handled` promise then never resolved.
Fix: the listener sets a boolean, and the forged message is re-posted from the frame inside `expect.poll` until the app's listener has seen it (state-based, no sleep).
Checks run:
- `env -u INTERPOINT_TEST_DATA npx playwright test --project=firefox --workers=2 -g "wrong token" --repeat-each=60 --timeout=20000`: 60 passed, 0 failed.
- Full Firefox, no drive, `--workers=2`, 3 runs: 55 passed each (5 skipped).
- `npm test`: 70 passed (10 files, includes the tester's round-1 unit tests); lint and build clean; no `interpoint-deckinfo*` left in /tmp.
