# T10 — Test handoff (card t_fa1f2203, branch `feat/t10-media-loader`)

## Setup

```
git fetch origin && git checkout feat/t10-media-loader
npm ci && npx playwright install firefox chromium
```

## Full suites

- `npm run lint` → clean. `npm run build` → OK.
- `npm test` → **166 passed** (16 files). New: `tests/unit/frame.test.js`; updated: `tests/unit/presenter.test.js`.
- `npx playwright test --project=firefox --workers=2` and `--project=chromium --workers=2`: with `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"` the developer saw **65 passed** in each (includes the IES-deck cases and 5 new `media.spec.js` cases). Without the variable the external-deck cases are not generated, so CI's count is lower; compare against the CI log.

## Test cases

| #   | What                                                                                                                                                                  | How                                                                                                        | Expected                                             | AC   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---- |
| 1   | Existing e2e incl. assembler parity (≤ 0.2 % differing pixels) and sandbox checks                                                                                     | full Playwright run, both projects                                                                         | all pass                                             | AC1  |
| 2   | Stage, thumbnails, presenter use loaded `blob:` pictures, no raster `data:image/`, GIF animates                                                                       | `npx playwright test media.spec --project=firefox` (and chromium)                                          | 5 pass                                               | AC2  |
| 3   | Loader accepts exactly one message, only from `parent`; rejects non-Blob media, non-UUID keys, non-string html, non-Map media; leaves unmatched placeholders; no eval | `npx vitest run tests/unit/frame.test.js`                                                                  | pass                                                 | AC3  |
| 4   | `sanitizeSlideDoc` (sync.js) rejects the same bad inputs; presenter link sends a doc only on a new slide                                                              | `npx vitest run tests/unit/presenter.test.js`                                                              | pass                                                 | AC3  |
| 5   | Presenter drops a malformed `doc` state message (e2e `presenter.spec.js` "forged messages")                                                                           | firefox/chromium                                                                                           | pass                                                 | AC1  |
| 6   | `?legacy` still works                                                                                                                                                 | open `/?legacy`, load `corpus/sample.pptx`, navigate                                                       | renders as before (stage has `data:image/` pictures) | spec |
| 7   | IES deck, Firefox (sandbox-limited: tester runs `--workers=1 --grep-invert "large deck\|speaker notes in the presenter"` with the variable set)                       | see left                                                                                                   | opens, 16 slides navigate, slides 3,4,7,8 animate    | AC4  |
| 8   | AC4 numbers                                                                                                                                                           | developer's three drive runs, in OWNER_GUIDE.md (displaying gap 33–50 ms vs 183–317 ms before; limit 3000) | recorded                                             | AC4  |

## Edge cases to try

- Forged `{html, media}` posted to the stage frame from the page after load, and from inside the frame: ignored (media.spec last test).
- `?legacy` deck then a normal deck then back: each opens (viewer clears `srcdoc`/mount state).
- Presenter opened before any deck, then deck opened; presenter opened mid-deck on slide N.

## Pending (not a failure)

AC5 / rule G: owner checklist O1 (steps at the top of OWNER_GUIDE.md).
