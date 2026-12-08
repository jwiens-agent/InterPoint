# T4 Synthetic fixture deck: test handoff (card t_f7825bbd)

Branch `feat/t4-fixture-deck`. Counts below are for the final head of the branch (unit: 8 files, 60 tests; Firefox e2e: 48 passed, 3 skipped; Chromium e2e: 48 passed, 3 skipped, in a sandbox without Google Chrome and without `INTERPOINT_TEST_DATA`).

## Setup

```
git fetch origin && git checkout feat/t4-fixture-deck
npm ci
npx playwright install firefox chromium
```

## Regenerate the deck

```
npm run fixtures            # prints: wrote .../corpus/fixture-media.pptx (22237 bytes)
git status --short          # expected: nothing under corpus/ changed (generator is deterministic)
```

## Test cases

| # | What | Input / command | Expected | AC |
|---|------|-----------------|----------|----|
| 1 | Unit suite | `npm test` | 8 files, 60 tests pass; `tests/unit/fixtures.test.js` has 10 tests | AC1 |
| 2 | Deck contents | `npx vitest run tests/unit/fixtures.test.js` | 6 slides, exactly 1 hidden (slide 5), notes on slides 1 and 2, none on slide 3, 16:9 | AC1 |
| 3 | GIF pattern + fix | same file | slide 2 HTML contains `<pattern` and `data:image/gif;base64,`; `unfreezeGifs` output has no `<pattern` and has `clip-path=` | AC1 |
| 4 | Audio | same file | slide 4 HTML contains `<audio ... src="data:audio/wav` | AC1 |
| 5 | Determinism | same file, plus run `npm run fixtures` twice and `shasum corpus/fixture-media.pptx` after each | the in-test builder output is equal twice and equal to the committed file; both shasums equal | AC1 |
| 6 | Diagnostic | same file | library reports `image part /ppt/media/missing.png not found` (slide 6). `npm run bench` shows `diagnostics: 3` for the fixture row | PLAN item 6 |
| 7 | Size | `stat -c %s corpus/fixture-media.pptx` (Linux) or `stat -f %z ...` (Mac) | 22237 bytes, below 204800 | AC4 |
| 8 | Firefox e2e | `npx playwright test --project=firefox` | 48 passed, 3 skipped (gif.spec.js needs Chromium + Chrome; external-deck viewer and parity tests need the variable). Log shows `fixture-media.pptx: GIF slides skipped, review manually: 2` | AC2 |
| 9 | Chromium e2e | `npx playwright test --project=chromium` | 48 passed, 3 skipped, same parity line | AC2 |
| 10 | Notes tests run | Firefox log lines `speaker notes › panel shows the notes of the current slide...` and `speaker notes in the presenter › notes follow the slide` | both show `✓`, not `-` | AC3 |
| 11 | CI | `gh api "repos/jwiens-agent/InterPoint/actions/runs?head_sha=<sha>"` | `ci` job completed, success, on the exact head | AC2/AC3 |
| 12 | Baseline | `node -e "console.log(require('./logs/baseline.json').map(r=>[r.file,r.source,r.slides]))"` | 7 rows: 5 old corpus rows, `fixture-media.pptx` (6 slides, corpus) and the IES row (16 slides, external) | PLAN |
| 13 | Manual in Firefox | `npm run dev`, open the URL, choose `corpus/fixture-media.pptx` | counter reads `1 / 5` (hidden slide excluded); slide 2 shows a rectangle alternating red/blue about every 0.1 s; slide 4 DOM has an `<audio>` inside `.pp-media` (inspect inside the sandboxed frame or check the presenter); slide 5 is never reached with arrow keys; notes panel shows notes on slides 1 and 2 and the placeholder on 3 | AC1-3 |

## Edge cases / failure paths

- Edit the script (for example change a note), run `npm run fixtures`, and confirm `fixtures.test.js` "generator is deterministic and matches the committed deck" fails until the new deck is committed.
- Set `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"` and run `npx playwright test --project=firefox --workers=1` (the IES deck crashes Firefox under parallel workers in a 6 GB sandbox). Not run by the developer for the full e2e suite; only `npm run bench` was run with the variable.
- `git status` must show no `.pptx` from the drive.

## Full suite

```
npm run lint && npm test && npm run build && npx playwright test --project=firefox
```
Expected: lint clean; 60 unit tests pass; build ok; Firefox 48 passed, 3 skipped.
