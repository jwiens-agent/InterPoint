# T6 — e2e reliability: owner guide

## What changed and why
The e2e suite had fixed sleeps (`waitForTimeout`) that sometimes were too short. They are replaced by waits on the player's own state (slide, step, transition) or on the screen settling. Duplicated GIF helpers moved to `tests/support/viewer.js`. Deck facts (slide count, notes, GIF slides) are computed once and cached (`tests/support/deckInfo.js`) instead of parsing the 82 MB deck in Node a dozen times, which pushed a 3 GB machine into Firefox "Page crashed". Runs with `INTERPOINT_TEST_DATA` use one worker. CI prints per-project `unexpected/flaky` counts. `fixture-media.pptx` must be detected as a GIF deck (a regression fails instead of skipping). The notes test skips with a reason for a deck with notes on every slide. No retries, no longer timeouts as a fix (only 180–300 s caps for the big external decks), no product code changed.

## Run it on the Mac
```
npm ci && npx playwright install firefox chromium && npm run build
# without the drive (like CI)
CI=1 npx playwright test --project=firefox        # 55 passed, 5 skipped
# with the drive
INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox   # 60 passed
```

## Manual checks
1. Run the first command: expect 55 passed, 5 skipped. Skip reasons appear on the `[test-data]` line of the output. On a small machine (3 GB) add `--workers=2`.
2. Run the drive command: expect 60 passed, no skips; the log shows "worst frame gap … displaying ~200–300 ms".
3. `grep -rn waitForTimeout tests` → 3 hits in e2e specs (plus the tester's unit test that scans for them): the 2.2 s negative observation in `presenter.spec.js` and 2 unchanged calls in the T4 tester spec `fixture-media.tester.spec.js`. The GIF sampler no longer sleeps (round 1).
4. Open the PR's latest CI run, step "e2e stats per project": `unexpected 0, flaky 0` for firefox, chromium and chrome.

## Files worth reading, in order
1. `tests/support/viewer.js` — shared helpers: open a deck, click and wait for the player to move, settled screenshots, GIF checks.
2. `tests/support/deckInfo.js` — one-time deck facts; the disk cache lives only in a private per-run temp dir (0700, files 0600) created by `playwright.config.js` and removed by `tests/support/globalTeardown.js`.
3. `tests/e2e/viewer.spec.js`, `sidebar.spec.js`, `presenter.spec.js` — sleeps replaced by state polls.
4. `tests/e2e/gif.spec.js`, `gif-chrome.spec.js` — use the shared helper; fixture detection assertion.
5. `tests/e2e/assembler-parity.spec.js`, `notes-links.spec.js` — memory, timeouts, notes skip.
6. `playwright.config.js`, `.github/workflows/ci.yml` — serial workers with external data; stats step.

## Known limits
- The IES deck leaves a thin margin on a 3 GB machine; I did not touch product memory use (that would be a separate task).
- The Chrome GIF guard was only run in CI.
- Local CI-equivalent timing was measured, not the real runner's.
