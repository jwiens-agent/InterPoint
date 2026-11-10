# InterPoint — Phase 2 Handoff Report

**Date:** 2026-11-10
**Phase covered:** Phase 2 (our own viewer shell)
**Status:** Phase 2 complete, with the open review items in §4. Phase 3 not started.

---

## 1. What exists now

The app no longer shows the library's ready-made page. A worker returns slide HTML, shared CSS and player data (`loadPresentation` → `renderSlides`); our own assembler builds the deck document; the sandboxed iframe presents it. On top of that:

- **Thumbnail sidebar** (toggle: "Slides"), click or Enter to jump, current slide highlighted.
- **Speaker-notes panel** under the stage.
- **Deep links:** the app URL hash follows navigation (`#slide-N`) and `#slide-N` opens that slide.
- **Presenter window** ("Presenter" button): current slide, notes, timer (pause/resume/reset), First/Prev/Next/Last, arrow keys. Synced both ways with the main window.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server, http://localhost:5173 |
| `npm run build` | Production build of both pages into `dist/` (checked) |
| `npm test` | Vitest, 50 tests |
| `npm run e2e` | Playwright/Chromium, 49 tests, about 4 minutes (one spec also needs real Google Chrome, see §2.11) |
| `npm run lint` | ESLint |

Adding `?legacy` to the app URL renders with the library's own `convert()` page (the Phase 1 output). Tests use it as the reference.

### Files added or changed

| Path | Role |
| --- | --- |
| `src/assembler.js` | Ordered slide records → one deck document. Output is byte-identical to the library's `convert()` for the 5 small corpus decks and the large one |
| `src/deck.js` | Deck state from player data: slides in presentation order (hidden excluded), titles, notes, `#slide-N` parsing |
| `src/thumbnails.js` | One-slide documents and the sidebar (one sandboxed iframe per thumbnail, lazy) |
| `src/slideDocs.js` | One-slide documents as shared Blob URLs (thumbnails and presenter load the same URL) |
| `src/sync.js` | Main-window side of the presenter link, message validation (`parseCommand`, `sanitizeDeck`, `isSlideUrl`) |
| `src/timer.js` | Timer with injectable clock, `formatElapsed` |
| `src/presenter.js`, `presenter.html` | The presenter window |
| `src/gifFix.js` | Rewrites GIF pattern fills so Chrome animates them (see §2.11) |
| `src/viewer.js`, `src/bridge.js` | Per-deck token on state messages; bridge patches the player (see §2) |
| `src/convert.worker.js`, `src/convertClient.js`, `src/main.js`, `index.html`, `vite.config.js` | Wiring, layout, two-page build |
| `tests/unit/*`, `tests/e2e/*` | Unit tests; e2e specs `assembler-parity`, `playback`, `sidebar`, `notes-links`, `presenter`, `gif` (plus Phase 1's `viewer`) |

---

## 2. Design decisions worth knowing

1. **Converted slide HTML never enters the app's own DOM.** Thumbnails and the presenter slide are sandboxed iframes (`sandbox="allow-scripts"`, no `allow-same-origin`, pointer events off). Tests check this.
2. **Thumbnail and presenter slides are list-mode, one-slide documents** with the player included so text layout matches the stage. They are shared Blob URLs, so nothing large crosses the `BroadcastChannel`.
3. **Main deck loads first.** Thumbnails start loading only after the deck's first state report. Without this, the 82 MB deck took 5.5–6.3 s to become usable instead of 2.6–2.8 s.
4. **Per-deck token** on bridge state messages replaces waiting for the iframe `load` event. Messages from a deck being replaced are dropped, and huge decks are usable before `load` fires.
5. **Toolbar buttons stay disabled until the deck reports state.** Commands sent earlier were silently lost on big decks.
6. **The counter shows the real slide count from the start** (hidden slides excluded). It used to show 18, then 17, for `objects.pptx`.
7. **Running past the last slide stays on it.** The library's `end()` toggles a black overlay the toolbar could not dismiss; the bridge replaces it with a no-op and clears any B/W blank screen on toolbar commands. If you prefer an explicit "end of show" screen, that is a small change.
8. **`#slide-N` uses presentation position** (same numbering as the counter). A link applies to the first deck opened on the page, not to one that replaces it.
9. **Presenter commands are validated.** Anything from the channel is untrusted: only next/prev/first/last and integer `goto`. The presenter accepts only well-formed deck data and same-origin `blob:` slide URLs.
10. **Presenter title** is the presentation's own title, falling back to the file name.
11. **Animated GIFs are rewritten for Chrome.** Chrome freezes a GIF painted as an SVG `<pattern>` fill (how the library draws every stretched picture) when the slide runs in a sandboxed iframe; Firefox animates it. The same GIF as a plain SVG `<image>`, `<img>` or CSS background animates in the sandbox. `src/gifFix.js` (applied in `convert.worker.js`, render path only) turns each GIF pattern fill into an `<image>` clipped to the same path, keeping the original path for strokes and any shape transform. It is conservative: anything not matching the library's exact output is left untouched. `?legacy` still uses the library's own page, so GIFs stay frozen there in Chrome. The vendored library is unchanged. Verified in Chrome 157 on IES slides 3, 4, 7, 8 (all animate; soft-edge effect intact).

---

## 3. Gate results

| Gate item | Result |
| --- | --- |
| Assembled output looks the same as Phase 1 output for every corpus deck (screenshot comparison) | **Pass, with GIF slides skipped (see §4).** Strict: at most 0.2% differing pixels per slide, fixed 1280×720 viewport, each slide frozen at step 0, captured until two frames are identical. Also byte-identical HTML for all decks. Stable over repeated runs |
| Animations and transitions still play | **Pass** on `animation.pptx` (4 slides with steps, 49 one-second transitions), on both the assembled and `?legacy` paths: transition plays and finishes on the right slide, steps play one Next at a time, Prev replays in reverse |
| Clicking a thumbnail opens that slide | Pass (mouse and Enter) |
| Presenter window follows the main window | Pass, both directions, including thumbnail clicks, keyboard, deck replacement, and a presenter opened before any deck |
| Unit tests: N slides in → N sections and N player entries, same order | Pass (`tests/unit/assembler.test.js`) |
| Notes, deep links, timer | Pass (notes checked against values read independently with the library) |
| GIFs animate in Chrome | **Pass.** `tests/e2e/gif.spec.js` runs in real Chrome (`channel: 'chrome'`), checks every GIF slide of the IES deck changes over time, and fails with the fix removed (slides 3, 4, 7, 8 frozen). Skips if Chrome or the deck is missing. Playwright's bundled Chromium does not reproduce the freeze, so it cannot guard this |

Totals at hand-off: 50 unit tests, 49 e2e tests, lint clean, production build OK. Last full e2e run: 47 passed, 2 failed, both on the IES deck and both explained in §4 (items 7 and 10).

Large deck (82 MB, Chromium): worst frame gap while converting 17 ms; while displaying about 1.0–1.6 s (Phase 1: 1.2 s). The e2e limit is 3 s. Unchanged known limit (risk R6, Phase 3).

---

## 4. Known gaps and open items

1. **GIF slides are not compared pixel-for-pixel.** Slides 3, 4, 7, 8 of the IES deck contain animated GIFs, which cannot be frozen from outside the sandbox. The parity test skips them (detected from content) and prints the list each run. The GIFs now animate in Chrome (§2.11) and the user has confirmed they work. Note the assembled HTML for GIF slides is no longer byte-identical to the library output by design; the assembler unit test uses the library output directly and is unaffected.
2. **Presenter view is a static slide.** It uses the same list-mode document as the thumbnails, so it does not run the slide's animations. I have not checked how animated slides look there. Steps and transitions play in the main window.
3. **Thumbnails on very large decks.** Each thumbnail document carries its own slide's images and the shared CSS, including any embedded fonts. They load lazily and after the main deck, but media is still duplicated until Phase 3 moves it out of inline data URIs. The presenter slide is built on demand the same way.
4. **Only Chromium has been tested.** Presenter and `BroadcastChannel` behavior in Firefox and Safari is unchecked.
5. **No persistence.** Reloading the page loses the deck, so a `#slide-N` link only takes effect after a file is opened. Phase 3.
6. **Corpus coverage** (unchanged from Phase 1): no known 4:3-with-video or embedded-font deck. `sample.pptx` is 4:3 and the sidebar handled it. Only the IES deck has speaker notes; the notes tests skip themselves if it is missing from `corpus/`.
7. **Transient failures under load.** In one full e2e run, 10 tests failed together about 3.6 s each, then passed on the next run and individually; in the last full run the speaker-notes panel test (IES deck) failed once and passed alone. No cause found; it looks like load on the large deck.
8. **`npm audit`**, the `E:` safe-directory note and the IES deck being excluded from git are unchanged from the Phase 1 handoff.
9. **New dev dependencies:** `pixelmatch` and `pngjs`, for the screenshot comparison.
10. **Stale baseline.** The IES deck in `corpus/` was replaced on 2026-11-10 (now 16 slides). `logs/baseline.json` still says 10, so `viewer.spec.js` "import + navigate IES..." fails its `<= baseline` check. Fix: re-run `npm run bench` (overwrites `logs/baseline.json`) or relax the check. Not done yet.
11. **Chrome-only GIF test.** `gif.spec.js` needs installed Google Chrome (or `CHROME_PATH`) and the IES deck; on other machines it skips.

## 5. Next step

Phase 3: persistence and deck library. Use the `mediaUrl` hook to store pictures and video as Blobs in IndexedDB; this should also remove the large-deck display freeze and the media duplication in §4.3. The slide records and the deck state module from this phase are the shape the §3.1 data model needs.
