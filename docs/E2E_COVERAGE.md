# e2e coverage (Firefox first)

Every feature of the app, the test that covers it, and where that test runs. "CI" means the `ci` job on a pull request
(Firefox and Chromium projects, the committed fixture and corpus decks only). "Drive" means a local run with
`INTERPOINT_TEST_DATA` set (the 82 MB IES deck on the owner's external drive); the drive is never available in CI.

Commands (run from the repo root, after `npm ci`):

| Run | Command |
| --- | --- |
| Firefox, no drive | `npx playwright test --project=firefox` |
| Chromium, no drive | `npx playwright test --project=chromium` |
| Chrome GIF guard (needs Google Chrome installed) | `npx playwright test --project=chrome` |
| Firefox with the drive | `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1` |

Use `--workers=1` with the IES deck: Firefox crashes under parallel workers on that deck in a 6 GB sandbox.
Reports go to `playwright-report/<project>/` and `test-results/<project>.json` (one set per project, nothing is overwritten).

## Coverage table

| Feature | Spec › test | CI firefox | CI chromium | Drive (IES deck) |
| --- | --- | --- | --- | --- |
| Import | `viewer.spec.js` › "import + navigate <deck>" (every corpus deck incl. `fixture-media.pptx`); `assembler-parity.spec.js` › "assembled output matches Phase 1 output" | yes | yes | yes (IES added) |
| Toolbar navigation (next / prev / first / last, past the last slide) | `viewer.spec.js` › "import + navigate <deck>"; "advancing past the last slide stays on it…" | yes | yes | yes |
| Keyboard navigation | `viewer.spec.js` › "keyboard navigation inside the deck"; `presenter.spec.js` › "stays in sync both ways" (keys in the presenter) | yes | yes | no (corpus deck only) |
| Thumbnail sidebar | `sidebar.spec.js` › 6 tests (count, click/Enter, highlight, sandboxed + rendered, lazy load, hide/show) | yes | yes | no (corpus deck only) |
| Notes panel | `notes-links.spec.js` › "speaker notes: fixture-media.pptx › panel shows the notes…"; "a deck without notes shows the placeholder" | yes (fixture) | yes (fixture) | yes (IES, 14 of 16 slides have notes) |
| Deep links (`#slide-N`) | `notes-links.spec.js` › "deep links" (6 tests) | yes | yes | no (corpus deck only) |
| Presenter sync main → presenter | `presenter.spec.js` › "stays in sync both ways…"; "a thumbnail click in the main window moves the presenter too"; "opening a different deck updates the presenter" | yes | yes | no |
| Presenter sync presenter → main | `presenter.spec.js` › "stays in sync both ways…" (buttons and keys); "forged channel messages…" | yes | yes | no |
| Presenter notes | `presenter.spec.js` › "speaker notes in the presenter: fixture-media.pptx › notes follow the slide" | yes (fixture) | yes (fixture) | yes (IES) |
| Invalid-file error | `viewer.spec.js` › "invalid files show an error and the app keeps working" | yes | yes | no (needs no deck) |
| Large-deck responsiveness (converting < 1000 ms, displaying < 3000 ms) | `viewer.spec.js` › "large deck conversion does not freeze the page" | yes, on the largest corpus deck (`sample.pptx`, 0.2 MB) | yes (same deck) | yes: the IES deck is the largest, so the same test measures it |
| GIF animation on the stage | `gif.spec.js` › "GIF slides animate on the stage: <deck>" (every deck with a GIF on a visible slide) | yes (`fixture-media.pptx`, slide 2) | yes (same) | yes (IES slides 3, 4, 7, 8) |
| GIF animation in real Google Chrome (freeze guard) | `gif-chrome.spec.js` (`chrome` project) | n/a (runs only in `chrome`) | n/a | yes, with Chrome installed |
| Worker crash path | `errors.spec.js` › "worker crash: the error is shown and the next valid file loads" | yes | yes | no |
| Diagnostics panel | `errors.spec.js` › "diagnostics panel lists the fixture deck diagnostics" | yes | yes | no |

What runs only with the drive (the five tests that CI reports as skipped, each with the printed reason `INTERPOINT_TEST_DATA not set`):
the external-deck placeholders of import, parity, GIF, notes panel and presenter notes. They run on the IES deck with the drive. The large-deck test is not among them: it runs in CI on `sample.pptx` and on the IES deck with the drive.

## Chrome GIF guard: effective in CI? **No**

PLAN T5 asked whether the Chrome freeze reproduces in CI's Google Chrome, because that decides rule G.
Measurement: throwaway branch `throwaway/t5-gif-guard` disables `unfreezeGifs` in `src/convert.worker.js`
(so the GIF stays an SVG pattern fill). Its CI run, https://github.com/jwiens-agent/InterPoint/actions/runs/48185164512,
shows the `chrome` project **passing** on `fixture-media.pptx` (`[chrome] fixture-media.pptx: GIF slides 2, frozen: none`)
even with the fix off.

- guard effective in CI: **no** (with the fixture deck on ubuntu-latest's headless Chrome).
- Consequence (PLAN rule G): a task that changes the GIF markup the browser receives (T10 for certain) needs the owner's
  approval before merge, and the owner runs checklist O1 in real Chrome.
- The guard is still useful on the owner's Mac with the drive (the IES deck is the case that froze in Phase 2).
  No attempt was made to make the fixture GIF freeze; the guard was not changed to fit the result.
