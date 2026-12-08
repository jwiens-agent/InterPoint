# T5 owner guide: Firefox e2e coverage, GIFs, Chrome guard

## Run it

```
npx playwright test --project=firefox       # Firefox, no drive: 54 passed, 5 skipped
npx playwright test --project=chromium      # Chromium, no drive: 54 passed, 5 skipped
npx playwright test --project=chrome        # real Google Chrome GIF guard (skips if Chrome is missing)
INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1   # with the drive: 59 passed
```

## What changed and why

Every existing feature now has a test that runs in Firefox and Chromium in CI, and `docs/E2E_COVERAGE.md` lists them
with what runs in CI and what needs the drive. GIF animation is checked in both browsers on the committed fixture deck
(and on the IES deck, slides 3, 4, 7, 8, when the drive is set). The Chrome-only freeze check moved to its own `chrome`
project, which CI runs as a new step. New `errors.spec.js` covers the crashed-worker path and the diagnostics panel.
The notes tests now also run on the IES deck, not just the fixture. Reports are written per project, so Chromium no longer
overwrites Firefox's report and JSON.

**The big finding:** with the freeze fix switched off (a throwaway branch), the `chrome` guard in CI still passed. CI's Chrome
does not freeze the fixture GIF. So the guard cannot protect the fix in CI. Under plan rule G, the T10 task (which changes
how GIFs are referenced) needs your approval and your hands-on check (checklist O1: open the IES deck in real Chrome and
Firefox, slides 3, 4, 7, 8 must move). Throwaway run: https://github.com/jwiens-agent/InterPoint/actions/runs/48185164512.
Branch `throwaway/t5-gif-guard` is still on GitHub on purpose; it needs deleting by you.

## Manual checks

1. Run the Firefox command above. Expect `54 passed`, `5 skipped`.
2. `ls playwright-report test-results`: you see `firefox` and `chromium` folders and `firefox.json`, `chromium.json`.
3. With the drive, run the drive command. Expect `59 passed`; the log has `GIF slides 3,4,7,8, frozen: none` and
   `worst frame gap converting 17 ms, displaying 250 ms` (numbers vary a little).
4. On your Mac with Chrome installed, run `npx playwright test --project=chrome` with and without the drive:
   passes, and prints `[chrome] ... frozen: none` per deck. With the drive this covers the IES deck, the real freeze case.

## Files worth reading, in order

1. `docs/E2E_COVERAGE.md`: the coverage table and the guard result.
2. `tests/e2e/gif.spec.js`: browser-agnostic GIF test; deck and slides chosen by one visible-slide function.
3. `tests/e2e/gif-chrome.spec.js`: the Chrome freeze guard (header explains the measured result).
4. `tests/e2e/errors.spec.js`: worker crash and diagnostics panel.
5. `playwright.config.js`: `chrome` project, per-project report/JSON paths.
6. `.github/workflows/ci.yml`: Chrome step and the failure upload.
7. `tests/e2e/notes-links.spec.js`, `tests/e2e/presenter.spec.js`: notes tests also run on external decks.

## Limits

- CI cannot exercise the IES deck, so large-deck responsiveness in CI is measured on `sample.pptx`; the IES numbers come from drive runs.
- The Chrome guard cannot catch the freeze on the CI fixture (see above). I could not run real Chrome in my Linux ARM sandbox (no Chrome build for it); the guard was only ever run in CI.
- Only the notes tests iterate external decks; thumbnails, deep links and presenter sync run on corpus decks.
- No product bug was found in Firefox; `src/` is unchanged (`src/gifFix.js` untouched).
