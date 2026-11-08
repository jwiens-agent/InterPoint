# InterPoint — Phase 1 Handoff Report

**Date:** 2026-11-08
**Phases covered:** Phase 0 (foundation) and Phase 1 (import a PPTX and navigate)
**Status:** Phase 1 complete. Phase 2 not started.

---

## 1. What exists now

A browser app where you pick or drag in a `.pptx`, `.ppsx` or `.potx`, it converts in a Web Worker, and the deck is presented in a sandboxed iframe with a toolbar.

Run it with `npm run dev`, then open http://localhost:5173. Opening `index.html` as a file does not work (ES modules and workers are blocked on `file://`).

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 5173 |
| `npm test` | Vitest unit tests (7) |
| `npm run e2e` | Playwright tests in Chromium (10). Starts the dev server, or reuses a running one. First run needs `npx playwright install chromium` |
| `npm run bench` | Conversion time and size per corpus deck, written to `logs/baseline.json` |
| `npm run lint` | ESLint |

### Files

| Path | Role |
| --- | --- |
| `index.html` | Page, styles, toolbar, drop zone, diagnostics panel |
| `src/main.js` | UI wiring: file open, drag and drop, toolbar, keyboard, fullscreen, error display |
| `src/convert.worker.js` | Runs the library's `convert()` off the UI thread |
| `src/convertClient.js` | Promise wrapper around the worker. Reports worker crashes as errors instead of hanging |
| `src/validate.js` | Pre-checks the file: extension, non-empty, ZIP signature (`PK`) |
| `src/viewer.js` | Puts the converted HTML in the iframe through a Blob URL |
| `src/bridge.js` | Script injected into the converted page. Relays toolbar commands and slide state over `postMessage` |
| `vendor/PPTX2HTML/` | The library, pinned (see `vendor/VENDOR.md`) |
| `corpus/` | Test decks |
| `tests/unit/`, `tests/e2e/` | Tests. `tests/e2e/viewer.spec.js` is the Phase 1 gate |
| `scripts/bench.mjs` | Benchmark script |

---

## 2. Design decisions worth knowing

1. **The iframe is sandboxed without `allow-same-origin`.** It has `sandbox="allow-scripts allow-popups"`. Deck scripts get an opaque origin and cannot reach the app. This differs from the roadmap's Phase 1 wording, which says the toolbar calls `window.pptxPlayer` inside the iframe directly. That would need `allow-same-origin`, which together with `allow-scripts` defeats the sandbox. Instead, `bridge.js` is injected before the last `</body>` and the toolbar sends commands (`next`, `prev`, `first`, `last`, `goto`). The bridge reports `{index, total, slide, step, steps, running}` about every 100 ms, only when it changes. The slide counter comes from the player's own `order()`, so hidden slides are handled the way the player handles them.
2. **Blob URL, not `srcdoc`.** Blob URLs avoid pushing a very large string through an attribute.
3. **Fullscreen** is requested on the app's stage element, with `allow="fullscreen"` on the iframe so the player's own fullscreen button also works. While the stage is fullscreen the toolbar is hidden, so you leave with Esc.
4. **A newer file replaces the current deck only on success.** A bad file shows an error and leaves the open deck alone. A load token drops results from an older, slower conversion.
5. **Library pinned** at commit `c8a96ebef4516e9d483c0bc54c61a3245c15aeb4` (v1.0.0, 2026-10-24). Its `.git` and `node_modules` were removed. Re-run `npm run bench` and `npm run e2e` before upgrading.

---

## 3. Gate results

### Phase 0

| Gate item | Result |
| --- | --- |
| Library unit tests pass or the failure is understood | 39 of 39 pass with dev dependencies installed. The roadmap's earlier "35 of 36" failure was the missing `pngjs` |
| `convert()` runs in a Web Worker for every corpus deck | Pass, all 6 decks |
| Conversion time and output size recorded | Pass, `logs/baseline.json` |
| `npm test` and `npm run e2e` run green | Pass |

### Phase 1

| Gate item | Result |
| --- | --- |
| Every corpus deck imports and shows slide 1 | Pass (6 of 6) |
| Toolbar and keyboard navigation reach every slide, first to last and back | Pass. Also covers Home/End and the First/Last buttons |
| Slide counter matches the deck's slide count | Pass. Counter never exceeds the library's slide count (hidden slides are excluded by the player) |
| Invalid file shows an error and the app keeps working | Pass for wrong extension, non-ZIP content, and a corrupt ZIP. The next valid file loads normally |
| Large deck does not freeze the page during conversion | **Partly met.** See below |
| E2E covers import → next ×N → end → previous → fullscreen | Pass |

**Large-deck freeze.** The 82 MB deck was measured in Chromium:
- While converting, the worst frame gap is 17 ms. Conversion itself does not block the page.
- After conversion, there is a freeze of about 1.2 s while the iframe parses about 109 MB of HTML. Every picture is inlined as a data URI. This is roadmap risk R6 and is expected to be fixed by the Phase 3 `mediaUrl` change.
- The e2e test requires under 1 s while converting and under 3 s while displaying. The 3 s figure was chosen by me, not set by the roadmap, so the gate item as written is not fully met. It is a known limit, not a regression.

### Baseline (Node, main thread)

| Deck | Input KB | Slides | Output KB | ms |
| --- | --- | --- | --- | --- |
| sample.pptx | 237 | 19 | 514 | 70 |
| animation.pptx | 85 | 54 | 204 | 30 |
| drawing.pptx | 41 | 13 | 501 | 60 |
| objects.pptx | 52 | 18 | 264 | 25 |
| text.pptx | 25 | 8 | 166 | 14 |
| IES-ASHRAE 209 (user deck) | 82,115 | 10 | 109,075 | 170 |

All decks report 0 diagnostics, so the Diagnostics panel has not been seen with real content.

---

## 4. Known gaps and open items

1. **Corpus coverage.** The roadmap asked for 3–5 real decks (16:9, 4:3, video, embedded fonts, large). The corpus has the library's 5 samples plus one large user deck. It is not known which of the 4:3, video and embedded-font cases that deck covers. This matters from Phase 3 (media) and Phase 5 (mixed sizes).
2. **Display freeze on very large decks** (above). Revisit in Phase 3.
3. **`npm audit`** reports a moderate advisory in Vitest's `@vitest/mocker`. It is in dev tooling only. The 3.x release tried (3.2.7) still shows it, and the fix would be a major-version bump. Left alone.
4. **The 82 MB user deck is not in git.** It is excluded in `.gitignore`. Other contributors need their own copy in `corpus/`. The e2e large-deck test uses whichever corpus file is largest, so it still runs, but against a different deck.
5. **Git needs a safe-directory exception on this drive.** `E:` does not record file ownership, so git refuses to run in the repo unless told it is safe. Commits in this session used a one-off `-c safe.directory=*`. To fix it for your own use, run `git config --global --add safe.directory E:/bin/interpoint`.
6. **Diagnostics panel, worker crash path and fullscreen from the player's own button** are covered only partly or not at all by automated tests.

## 5. Open questions carried from the roadmap (§6)

Decide before Phase 2 (item 1 is settled):
1. **Framework — DECIDED (2026-11-08): vanilla JS (ES modules) + Vite, no UI framework, for all phases.** Keep UI code as small modules with explicit state so Phases 4–7 stay manageable.
2. **Browser-only or server-backed.** Browser-only is assumed until Phase 8.
3. **Who uses it, and which browsers.** Only Chromium has been tested.

## 6. Next step

Phase 2: switch from `convert()` to `loadPresentation` → `renderSlides` + `playerData`, build the deck assembler, and add the thumbnail sidebar, notes panel, presenter view and deep links. The Phase 1 output is the reference for the Phase 2 screenshot comparison.
