# T9 test handoff (card t_269a7650, branch feat/t9-separate-media)

## Setup
```
cd /Users/jwiens/hermes-workspace/repos/InterPoint/.worktrees/t_269a7650   # or your own checkout of the branch
git fetch origin && git checkout feat/t9-separate-media
npm ci
```
Full suite: `npm run lint && npm test --silent && npm run build && npx playwright test --project=firefox --workers=2`
Expected: lint clean; vitest **13 files, 124 passed, 1 skipped** (the skip is the IES deck test when `INTERPOINT_TEST_DATA` is unset); build ok; Playwright firefox **55 passed, 5 skipped**.

## Acceptance criteria
- **AC1 (inline unchanged).** `npx vitest run tests/unit/render.test.js -t "inline"`: one test per corpus deck (6) compares `renderDeck(bytes)` and `renderDeck(bytes,{media:'inline'})` to a copy of the old worker pipeline (`loadPresentation → renderSlides → map(unfreezeGifs)`), by deep equality and by `JSON.stringify`. Expected: pass. Independent check: build the harness under `docs/tasks/t_269a7650/tester/` that runs the worker pipeline on `origin/main` (`git show origin/main:src/convert.worker.js` logic) and this branch for every `corpus/*.pptx` and compares the JSON.
- **AC2 (separate).** `npx vitest run tests/unit/render.test.js -t "separate"`: per corpus deck: no `data:image|video|audio` left in slides or player data (except the library's URL-encoded hatch-pattern SVG, `data:image/svg+xml,`; only text.pptx has one); placeholder ids == media list ids; per-slide `mediaIds` == ids in that slide's HTML + player entry; each media part equals a `data:` payload of the inline output (so the library's bytes after `toWebImage`); fixture GIF slide rewritten (`<clipPath>`, no `<pattern>`, `<image href="ipmedia:<id>"`). Per-deck numbers are in `corpus-stats.txt`.
- **AC3.** `git diff origin/main -- tests/unit/gifFix.test.js` shows only added lines (a new `describe` at the end). `npx vitest run tests/unit/gifFix.test.js`: all old tests unchanged, plus 3 new.
- **AC4.** CI `ci` job green at the PR head sha.

## Edge cases already covered (add more in `tests/unit/render.tester.test.js`)
- Deck without media: `media: []`, `mediaIds: [[]]`.
- One image part used on two slides: one media part, same id on both slides.
- EMF and WMF built with the builder: delivered as `image/svg+xml`, bytes equal `toWebImage` output; `convertMetafiles:false` keeps `image/x-emf`.
- Unknown mode `media:'bogus'` throws `Unknown media mode`.
- Ids are random per call (two runs differ only by uuids).
- Worker transfer path (`src/convert.worker.js`) has no unit test (needs a Worker); it is exercised in inline mode by the e2e specs. For 'separate', try by hand: in a browser console on the built app, post `{kind:'render', options:{media:'separate'}}` to a worker made from `src/convert.worker.js` and check `media[i].bytes instanceof ArrayBuffer`.

## Optional external deck
`INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx vitest run tests/unit/render.test.js` runs the IES deck check in place (22 tests pass, 0 skipped). Do not copy the deck.
