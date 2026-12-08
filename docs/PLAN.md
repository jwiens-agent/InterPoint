# InterPoint — Plan: stabilisation (Firefox-first CI) and roadmap Phase 3

**Status:** proposed (architect), for owner review
**Date:** 2026-12-08
**Inputs:** `SPEC.md` (approved, `main` ed8bf54), `logs/ROADMAP.md` (still the authority for phase scope and test gates), `logs/PHASE1_HANDOFF.md`, `logs/PHASE2_HANDOFF.md`, `vendor/VENDOR.md`, and the code in `src/` and `tests/`.

This plan turns SPEC §5 into tasks. The stabilisation tasks (T1–T7) come first. Roadmap Phase 3 (T8–T14) follows. Phases 4–7 are listed in §7 as later work and get their own plan.

---

## 1. Task overview

| # | Task | Depends on | Can run in parallel with | Owner approval before merge |
| --- | --- | --- | --- | --- |
| T1 | CI workflow (lint, unit, build, e2e Firefox + Chromium) | — | — | no |
| T2 | Dependency updates (vite 7.3.x, vitest 5, audit fix, Playwright) | T1 | T3 | no |
| T3 | External test data (`INTERPOINT_TEST_DATA`) and the stale baseline | T1 | T2 | no |
| T4 | Synthetic fixture deck (notes, animated GIF, audio) for CI | T2, T3 | — | no |
| T5 | Firefox e2e for every existing feature; GIFs in Firefox; Chrome GIF guard | T4 | — | no (see rule G, §4) |
| T6 | e2e reliability: 3 consecutive green CI runs | T5 | — | no |
| T7 | README: browsers, tests in Firefox, test data | T6 | T8 or T9 | no |
| T8 | Phase 3: storage module (IndexedDB) behind a boundary | T6 | T7 or T9 | no |
| T9 | Phase 3: worker returns media as separate Blobs (no UI change) | T6 | T7 or T8 | no |
| T10 | Phase 3: sandboxed media loader (stage, thumbnails, presenter) | T9 | — | **conditional**, rule G (§4) |
| T11 | Phase 3: save imports, reopen after reload | T8, T10 | — | no |
| T12 | Phase 3: library view (list, open, rename, delete, storage use) | T11 | — | no |
| T13 | Phase 3: export a deck as standalone `.html` | T12 | — | no |
| T14 | Phase 3: gate run and `logs/PHASE3_HANDOFF.md` | T13 | — | no |

The machine runs at most two cards at once. The only parallel pairs are T2 ∥ T3, and any two of T7, T8, T9. Their Files lists do not overlap. Everything else runs in sequence.

---

## 2. What the architect checked before planning (2026-12-08)

I ran these on a scratch copy of `main` (Linux arm64 container, Node 26, Playwright 1.55.1 with Firefox 141 and Chromium 140 headless shell). The evidence shapes several decisions below.

| Check | Result |
| --- | --- |
| `npm test`, `npm run lint`, `npm run build` on `main` | 50/50 pass, clean, OK |
| vite 7.3.8 + vitest 5.1.2 + `npm audit fix` | 50/50 unit tests pass with **no test or config change**, build OK, `npm audit` reports **0 vulnerabilities** |
| Full e2e in **Firefox**, dev server and production build (`vite preview`), 2 runs | **43 pass, 3 skip (IES deck absent), 1 fail** each time. The failure is test-side: `viewer.spec.js` "state messages from another deck" builds a `MessageEvent` with `source: frame.contentWindow`, and Firefox rejects a cross-origin `WindowProxy` there. About 2.2 min with 2 workers |
| Full e2e in **Chromium**, dev server | `assembler-parity` fails on every deck. Cause: after a full in-page reload (`/?legacy` then `/`), the worker's module load fails with `net::ERR_INSUFFICIENT_RESOURCES`, and the app reports "worker crashed". Minimal repro: `goto('/')`, open a deck, `goto('/')`, open a deck. Firefox never fails this way |
| Same minimal repro against the **production build** (`vite preview`) | passes in Chromium. This probably explains the Phase 2 "10 tests failed together" flakes too |
| Full e2e in Chromium against the production build | 39 pass. Parity and "closing the presenter" crash with `Target crashed` / "Unable to capture screenshot". This may be specific to the arm64 headless shell in my container. CI (x64) has to confirm |
| IES deck in **Firefox**, read in place from the external drive | 16 slides, 14 with notes, GIF slides 3, 4, 7, 8 **animate** (with the Chrome fix applied). Worst frame gap converting 18 ms, displaying 1067 ms; usable after 7.4 s |
| Parent-page `blob:` URLs used **inside** the opaque-origin sandboxed iframe (`<img>`, `fetch`) | **Fail in both Firefox and Chromium.** Phase 3 cannot just hand the iframe `URL.createObjectURL()` links |
| Blobs **posted into** the sandboxed iframe, which makes its own object URLs, substitutes them and rewrites itself with `document.open/write/close` | **Works in both:** `<img>`, CSS `background:url()`, `DOMContentLoaded` and `load` all fire |
| A Blob sent over `BroadcastChannel` to another window | Arrives as a readable `Blob` in both browsers |
| Library `mediaUrl` hook (`vendor/PPTX2HTML/src/render/context.js`) | When `mediaUrl` returns a URL, the library **skips** its EMF/WMF→SVG and TIFF→PNG conversion. Our hook must call the library's `toWebImage` itself |

---

## 3. Architecture

### 3.1 Components today (unchanged by stabilisation)

`main.js` (UI wiring) → `convertClient.js` → `convert.worker.js` (PPTX2HTML `loadPresentation` → `renderSlides`, then `gifFix.unfreezeGifs`) → `assembler.js` (slide records → one deck document) → `viewer.js` (Blob URL in a sandboxed iframe, `bridge.js` injected, per-deck token). Sidebar: `thumbnails.js` + `slideDocs.js` (one-slide documents). Presenter: `presenter.js` / `presenter.html`, linked by `sync.js` over `BroadcastChannel`, with validated messages. `?legacy` renders the library's own `convert()` page and is the reference for the parity test.

### 3.2 Test and CI architecture (T1–T6)

- **Playwright projects:** `firefox` (Desktop Firefox, primary, runs first) and `chromium` (Desktop Chrome). T5 adds `chrome` (`channel: 'chrome'`, Google Chrome as installed on `ubuntu-latest`), which runs only `gif-chrome.spec.js`.
- **e2e runs against the production build** (`vite build` + `vite preview` on port 4173), locally and in CI. `E2E_DEV=1` switches to the dev server for debugging. Reason: §2 shows the dev server's unbundled module worker failing in Chromium after a reload. The build is also what users get.
- **Retries 0 in CI.** SPEC requires a reliable suite, and retries would hide flakes. Playwright's JSON report records `flaky` and `unexpected` counts.
- **External test data:** `tests/support/testData.js` reads `INTERPOINT_TEST_DATA` (see §4, rule D). Specs and `scripts/bench.mjs` use it, and nothing hard-codes `corpus/IES-*`.
- **Fixture deck:** `corpus/fixture-media.pptx` is small, synthetic and committed. `scripts/make-fixtures.mjs` generates it with the vendored library's own test builder (`vendor/PPTX2HTML/test/fixtures/lib.mjs`, imported, not modified). It gives CI coverage of notes, animated GIFs and audio, which so far only the private IES deck had.

**CI workflow (`.github/workflows/ci.yml`), owned by T1:**
- `on: pull_request` (branches `[main]`) and `workflow_dispatch` only. No `push`, no `schedule`.
- `paths-ignore: ['**/*.md', 'docs/**']`.
- `concurrency: {group: "ci-${{ github.event.pull_request.number || github.ref }}", cancel-in-progress: true}`.
- `permissions: contents: read`.
- Exactly one job, `ci`, on `ubuntu-latest` with `timeout-minutes: 10`. No matrix and no other jobs; Linux only, no macOS or Windows runners.
- Steps:
  1. checkout
  2. `actions/setup-node` (Node 24, `cache: npm`)
  3. `npm ci`
  4. cache `~/.cache/ms-playwright` keyed on OS + the installed Playwright version
  5. install browsers: `npx playwright install --with-deps firefox chromium` on a cache miss, `npx playwright install-deps firefox chromium` on a hit
  6. `npm run lint`
  7. `npm test`
  8. `npm run build`
  9. e2e Firefox
  10. e2e Chromium, with `if: ${{ !cancelled() }}` so both browsers report
  11. (from T5) e2e chrome-GIF, also `!cancelled()`
  12. upload `playwright-report/` only on failure, with `retention-days: 7`

### 3.3 Phase 3 architecture (T8–T14)

```
import ─► worker: renderDeck(bytes, {media:'separate'})
            │  slide html + css with  ipmedia:<uuid>  placeholders
            │  media: [{id, mime, bytes}]   (EMF/WMF converted by toWebImage)
            ▼
        src/store/  (module boundary; IndexedDB backend via `idb`)
            decks ─ slides ─ stylesheets ─ media(Blob)
            ▼
        deck session: getDeck(id) + getMedia(ids)
            ▼
        assembler (unchanged) ─► src/frame.js mountDoc(iframe, {html, media: Map<id,Blob>})
            │   fixed loader doc in the sandboxed iframe receives {html, media} by postMessage,
            │   makes its OWN object URLs, replaces placeholders, document.open/write/close
            ▼
        stage (with bridge) · thumbnails · presenter (slide doc + Blobs over BroadcastChannel)

export: same records, placeholders → data: URIs, one offline .html file
```

**Storage boundary (keeps the team-sharing path open, SPEC §2):**
- Only `src/store/` knows about IndexedDB. The rest of the app uses an async API with plain objects and Blobs:
  - `saveImport(importResult) → deck`
  - `listDecks()`
  - `getDeck(id) → {deck, slides (in order), stylesheets}`
  - `getMedia(ids) → Map<id, Blob>`
  - `renameDeck(id, title)`
  - `deleteDeck(id)`
  - `usage()`
  - `close()`
- A server store can later implement the same API, next to IndexedDB or in its place. `tests/unit/store.contract.js` holds the behaviour tests as a function that takes a store factory, so a second backend reuses them unchanged.
- All ids are `crypto.randomUUID()`. There are no auto-increment keys, so records can move between stores and machines. Every record carries `schema: 1`. Decks also carry `createdAt`, `updatedAt` and a `rev` counter that goes up on every change, which a future sync needs for conflict checks.

**Data model** (ROADMAP §3.1; additions in bold). IndexedDB database `interpoint`, version 1:

| Store | Key | Fields |
| --- | --- | --- |
| `decks` | `id` | **`schema`**, `title`, `createdAt`, `updatedAt`, **`rev`**, **`stage: {width, height, show, customShows}`**, `slideIds[]` (order = presentation order), **`bytes`** (stored size) |
| `slides` | `id`, index **`deckId`** | **`deckId`**, `source: 'pptx'`, `origin: {fileName, importId, originalIndex}`, `html` (with placeholders), `cssId`, `player` (the `playerData.slides[]` entry), `width`, `height`, `notes`, `title`, `mediaIds[]`, `thumbnail: null` |
| `stylesheets` | `id` | `css` (one per import; embedded fonts stay inline here) |
| `media` | `id` | `mime`, `size`, `blob` |

- A slide belongs to exactly one deck (Phase 4 "duplicate" and Phase 5 "insert" create new slide records).
- Stylesheets and media may be shared by slides of several decks (Phase 5). **Delete is a sweep:** delete the deck and its slides, then delete every stylesheet and media record that no remaining slide references, all in one read-write transaction.

**Media in the sandbox:**
- The worker's `mediaUrl` returns `ipmedia:<uuid>`.
- §2 shows that the parent's `blob:` URLs do not load inside the opaque-origin iframe. Instead, `src/frame.js` loads one fixed loader document into each sandboxed iframe and posts it `{html, media}`.
- The loader turns each Blob into its own object URL, substitutes the placeholders, and writes the document. Blobs are handles, so no media bytes are copied per thumbnail. This removes the Phase 2 media duplication (SPEC §3 gap 5) and the 100 MB HTML string on large decks (risk R6).
- The iframes keep their sandbox exactly as today (`allow-scripts allow-popups` on the stage, `allow-scripts` on thumbnails and presenter, never `allow-same-origin`).

**Presenter:** the main → presenter `state` message carries `doc: {html, media}` instead of a `blob:` URL. `sync.js` validates it: `html` must be a string, media keys must be UUIDs, and media values must be `Blob`s. Anything else is dropped.

**URLs:** `?deck=<id>#slide-N`. The existing `#slide-N` keeps its meaning, and on reload the deck comes from the store. `?legacy` stays the unpersisted Phase 1 reference.

**Export:** `src/export.js` assembles the deck and swaps each placeholder for a `data:` URI built from its Blob. The output is one offline `.html` file with the player, without the bridge.

### 3.4 Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D1 | e2e runs against the production build (`vite preview`) | Chromium fails to load the dev server's module worker after a reload (§2); the build is what users run |
| D2 | One CI job with sequential steps: Firefox before Chromium, and later steps run even if an earlier e2e step failed | CI rules (one job, billed whole minutes), and both browsers still report |
| D3 | Retries 0 in CI | The reliability gate must see flakes, not hide them |
| D4 | Node 24 in CI, `engines.node >=22.12` | Current LTS; vitest 5 needs ≥22.12 |
| D5 | Upgrade vitest to 5.x in T2 (low-risk) | The spike shows 50/50 tests pass with no changes and it clears the critical advisories |
| D6 | Synthetic fixture deck made by the vendored test builder | CI has no IES deck; notes, GIF and audio need CI coverage; the vendor is not modified |
| D7 | External data only via `INTERPOINT_TEST_DATA`, no default path | SPEC §6: unset → skip with a printed reason |
| D8 | The slide-count check compares with a count computed by the library in Node, not with `logs/baseline.json` | The test stops depending on a committed deck that changes; baseline becomes a benchmark record only |
| D9 | Storage via `idb` behind `src/store/`, contract tests, UUIDs, `schema` and `rev` | SPEC §2 sharing path; `idb` is tiny and avoids IndexedDB transaction-lifetime bugs |
| D10 | Media as `ipmedia:<uuid>` placeholders plus the in-frame loader | Parent `blob:` URLs fail inside the opaque sandbox; the loader works in both browsers (§2) |
| D11 | Our `mediaUrl` calls the library's `toWebImage` | The library skips metafile conversion when `mediaUrl` returns a URL |
| D12 | Presenter gets `{html, media}` over `BroadcastChannel` | Blobs cross the channel in both browsers (§2); the presenter needs no store access |
| D13 | Garbage-collect stylesheets and media by sweep on delete | Correct even once media is shared across decks (Phase 5); meets "no orphaned blobs" |
| D14 | Export inlines media as `data:` URIs | One file that works offline (gate) |

---

## 4. Rules for every task

- **A. Scope.** A task changes only the files in its **Files** list. A small edit elsewhere is allowed only when lint or build needs it, and the PR explains it. Testers may add `*.tester.test.js` files in `tests/unit/` and `*.tester.spec.js` files in `tests/e2e/`, next to the developer's test file for the same module or spec, so the existing Vitest (`tests/unit/**/*.test.js`) and Playwright (`tests/e2e/*.spec.js`) patterns pick them up. Shared-file owners: `.github/workflows/ci.yml` T1 (later T5, T6); `playwright.config.js` T1 (later T5, T6); `package.json` T1 scripts, T2 deps, T4 scripts, T8 deps; `package-lock.json` T2, T8; `README.md` T7, T14; `src/main.js` and `index.html` T10–T13, in sequence.
- **B. Vendor.** `vendor/PPTX2HTML` stays pinned and unmodified. Importing from it (`src/util/webimage.js`, `test/fixtures/lib.mjs`) is fine. Work around library behaviour in our own code.
- **C. Architecture.** Vanilla JS + Vite, no UI framework. Converted HTML only ever lives in sandboxed iframes without `allow-same-origin`. Messages between windows and frames are untrusted and validated.
- **D. Test data (SPEC §6).**
  - Large or private decks (the 82 MB IES deck and any later ones) are read in place from the folder named by `INTERPOINT_TEST_DATA`. On the owner's Mac that is `/Volumes/Samsung USB/hermes/data/InterPoint/`, which the team's sandbox can also read.
  - Never copy them into the repo, a worktree or `corpus/`, and never commit them. Ignore macOS `._*` files when listing the folder.
  - When the variable is unset or the folder is missing (as in CI), tests that need those decks skip, and the run prints one `[test-data] …` line that names the variable and the reason. Everything else still runs.
  - **T3 introduces the variable and updates `gif.spec.js`, `notes-links.spec.js`, `presenter.spec.js` (notes), `viewer.spec.js` (IES import + large deck), `assembler-parity.spec.js` and `scripts/bench.mjs`.**
  - Bulky output (Playwright reports, traces, bench runs) stays git-ignored.
- **E. Firefox first.** Every e2e criterion is verified in the `firefox` project in CI, and in Chromium too unless stated. External-deck criteria are verified by the tester in Firefox with `INTERPOINT_TEST_DATA` set, and the PR records the command and the numbers.
- **F. Merge.** A task merges only on a green `ci` job at the PR's exact head. Docs-only PRs (T7, T14) do not trigger CI (`paths-ignore`) and merge on review. The owner has blanket-approved merges through Phase 3, so no task needs owner approval except under rule G.
- **G. Chrome GIF check.** Any task that changes the GIF markup the browser receives must show that GIFs still animate in **Google Chrome** (Playwright's bundled Chromium does not reproduce the freeze). That means a change to what `src/gifFix.js` outputs for existing input, or to how GIF media are referenced.
  - If T5 shows that the CI `chrome` guard fails with the fix disabled, the green guard is enough.
  - Otherwise the task is **owner approval before merge**, and the owner runs checklist O1 (§9).
  - Today this rule hits T10 for certain. T9 is exempt as long as its unit tests prove the app's (`'inline'`) output is byte-identical. T5 is affected only if it changes `gifFix.js`.
- **H. Quarantine (T1 to T6 only).** A test that fails in CI and belongs to a later task may be marked `test.fixme(<condition>, 'T6: <reason>')`, and the PR must list it. T6 removes every quarantine. No other skip or deletion of tests is allowed.

---

## 5. Stabilisation tasks

### T1 — CI workflow

**Goal:** GitHub Actions runs lint, unit tests, the production build and Playwright e2e in Firefox (primary) and Chromium on every pull request. Every later task merges on it.

**Build:**
- `.github/workflows/ci.yml` exactly as in §3.2 (steps 1–10 and 12; step 11 comes with T5).
- `playwright.config.js`:
  - projects `firefox` then `chromium`
  - `webServer`: `npm run preview -- --port 4173 --strictPort` in CI (the build step already ran) and `npm run build && npm run preview …` locally
  - `E2E_DEV=1` uses the dev server instead
  - `reuseExistingServer: !process.env.CI`
  - `workers: process.env.CI ? 2 : undefined`, `retries: 0`, `forbidOnly: !!process.env.CI`
  - reporters: `list`, `html` (never opens), and `json` to `test-results/results.json`
- `package.json` scripts: `preview`, `e2e:firefox`, `e2e:chromium` (`e2e` runs all projects).
- Fix the one test-side Firefox failure. In `viewer.spec.js` "state messages from another deck", send the forged message from inside the viewer frame (`frame.evaluate(() => parent.postMessage({...stale token...}, '*'))`) instead of constructing a `MessageEvent` with a cross-origin `source`. The test must still fail if the token check in `src/viewer.js` is removed; show this once and say so in the PR.
- Anything else that fails on the CI runner: quarantine per rule H.

**Acceptance criteria:**
1. `ci.yml` meets every bullet in §3.2 (triggers, `paths-ignore`, `concurrency`, a single job `ci`, `ubuntu-latest`, `timeout-minutes: 10`, npm cache, Playwright browser cache keyed on version, Linux only).
2. The T1 PR's CI run is green at its exact head. The log shows lint, unit (50 passed), build, Firefox e2e and Chromium e2e. A second run (re-run or `workflow_dispatch`) shows a Playwright cache hit.
3. Firefox: every test passes or skips. Skips are only for external data (printed reason) or quarantine (rule H, listed in the PR).
4. The PR body states the job duration, the Firefox and Chromium versions, and the pass/skip/quarantine counts per browser.
5. Locally, `npm run e2e:firefox` runs the suite against the production build.

**Files:** `.github/workflows/ci.yml` (new), `playwright.config.js`, `package.json` (scripts only), `tests/e2e/viewer.spec.js` (that one test, plus quarantine marks), any spec file only for rule-H quarantine marks.
**Depends on:** —
**Test approach:** the CI run itself; the tester also runs `npx playwright test --project=firefox` in the sandbox.

### T2 — Dependency updates

**Goal:** apply the vite security update and clear the dev-tooling advisories.

**Build:**
- vite → latest patched 7.x (≥ 7.3.8).
- vitest → ^5.1. Judged low-risk: the architect's spike passed 50/50 with no changes. Fallback: if anything beyond a config tweak is needed, stay on vitest 3 and say why in the PR.
- `npm audit fix` (cross-spawn via eslint).
- `@playwright/test` → latest 1.x, so CI tests a current Firefox stable.
- `engines.node: ">=22.12"`.
- No source changes.

**Acceptance criteria:**
1. `npm audit --audit-level=high` exits 0.
2. `npm ls vite` shows 7.x ≥ 7.3.8 and `npm ls vitest` shows 5.x (or the PR explains the fallback).
3. Unit 50/50, lint clean, build OK, CI green in both browsers.
4. The PR lists the Firefox and Chromium versions from the CI log.

**Files:** `package.json`, `package-lock.json`.
**Depends on:** T1. **Parallel with:** T3.
**Test approach:** CI; tester re-runs `npm ci && npm test && npm run build` in a fresh copy.

### T3 — External test data and the stale baseline

**Goal:** large or private decks come from `INTERPOINT_TEST_DATA` and skip cleanly without it. The slide-count check no longer depends on `logs/baseline.json`.

**Build:**
- `tests/support/testData.js`:
  - resolves the folder from `process.env.INTERPOINT_TEST_DATA`
  - `externalDecks()` lists `.pptx/.ppsx/.potx` files there and ignores `._*`
  - `allDecks()` returns corpus + external decks as `{name, path, external}`
  - `skipReason()`
  - logs one `[test-data] INTERPOINT_TEST_DATA not set — skipping tests that need external decks` line (or `… folder not found: <path>`) per process
- Update the specs that read `corpus/IES-*` or "the largest corpus deck":
  - `gif.spec.js`: the deck comes from the helper. It skips outside the `chromium` project with a reason, because its `channel: 'chrome'` cannot apply to Firefox; T5 restructures it.
  - `notes-links.spec.js` and `presenter.spec.js` (notes): search corpus + external for decks with notes.
  - `viewer.spec.js`:
    - import + navigate covers corpus + external decks.
    - The large-deck test uses the largest deck overall and prints its name and size.
    - The count check becomes `total === number of non-hidden slides`, computed in Node with `loadPresentation`/`renderSlides` (D8), instead of `<= baseline`.
  - `assembler-parity.spec.js`: corpus + external decks.
- `scripts/bench.mjs`: corpus + external decks; each row gains `source: 'corpus' | 'external'`. Regenerate `logs/baseline.json` with the drive available (IES = 16 slides).
- Keep the `.gitignore` entry for `corpus/IES-ASHRAE*.pptx` as a safety net.

**Acceptance criteria:**
1. `grep -rn "IES-" tests scripts` finds no hard-coded deck path (comments and the helper excepted).
2. Variable unset: `npx playwright test --project=firefox` passes. External-deck tests show as skipped, and the output contains the `[test-data]` line. Same when the variable points at a missing folder (reason names the path).
3. Variable set to `/Volumes/Samsung USB/hermes/data/InterPoint` (tester, Firefox): IES import + navigate (16 slides), notes panel, presenter notes, parity (GIF slides 3, 4, 7, 8 skipped and listed) and the large-deck test run and pass. The PR records the large-deck frame gaps.
4. `npm run bench` with the variable set writes `logs/baseline.json` with an IES row of 16 slides; without it, only corpus rows. No `.pptx` from the drive appears in `git status` or in any worktree or `corpus/`.
5. CI green.

**Files:** `tests/support/testData.js` (new), `tests/e2e/gif.spec.js`, `tests/e2e/notes-links.spec.js`, `tests/e2e/presenter.spec.js`, `tests/e2e/viewer.spec.js`, `tests/e2e/assembler-parity.spec.js`, `scripts/bench.mjs`, `logs/baseline.json`.
**Depends on:** T1. **Parallel with:** T2.
**Test approach:** e2e in Firefox with and without the variable; CI for the "unset" case.

### T4 — Synthetic fixture deck

**Goal:** CI covers speaker notes, animated GIFs, audio and the hidden-slide case without the private deck.

**Build:**
- `scripts/make-fixtures.mjs` (`npm run fixtures`) builds `corpus/fixture-media.pptx` with the vendored test builder (`vendor/PPTX2HTML/test/fixtures/lib.mjs`). The deck is 16:9, has at least 6 slides and is under 200 KB:
  1. title slide with notes
  2. a **stretched animated GIF** picture (at least 2 frames of clearly different colour, delay ≤ 20 cs, looping) with notes
  3. a PNG picture with no notes
  4. an audio clip (the builder's `wav()`)
  5. a hidden slide
  6. if feasible, a slide that produces at least 1 library diagnostic (for example a picture whose image part is missing); say in the PR if it is not feasible
- The GIF encoder is a few lines in the script (no new dependency).
- Commit the generated deck and the script.
- Regenerate `logs/baseline.json`.

**Acceptance criteria:**
1. `tests/unit/fixtures.test.js`:
   - the library loads the deck: the expected slide count, exactly 1 hidden slide, notes on at least 2 slides and empty notes on at least 1
   - the GIF slide's `renderSlides` HTML contains the library's GIF pattern fill, and `unfreezeGifs` rewrites it
   - an audio element is rendered
   - running the generator twice gives the same deck (same entries and contents)
2. All existing specs pass in Firefox and Chromium with the new deck in `corpus/`. The parity test skips and prints its GIF slide.
3. The notes-panel and presenter-notes tests now **run** in CI (not skipped) on this deck.
4. Deck size under 200 KB.

**Files:** `scripts/make-fixtures.mjs` (new), `corpus/fixture-media.pptx` (new), `tests/unit/fixtures.test.js` (new), `package.json` (scripts only), `logs/baseline.json`.
**Depends on:** T2, T3.
**Test approach:** unit (Node) + e2e in CI.

### T5 — Firefox e2e for every existing feature; GIFs in Firefox; Chrome guard

**Goal:** every SPEC §5 feature has an e2e test that runs in Firefox in CI. Animated GIFs are checked in Firefox, and the Chrome GIF fix keeps a guard.

**Build:**
- `docs/E2E_COVERAGE.md`: a table of each feature (import, toolbar navigation, keyboard navigation, thumbnail sidebar, notes panel, deep links, presenter sync main→presenter and presenter→main, invalid-file error, large-deck responsiveness, GIF animation) → spec/test name → runs in CI in firefox / chromium (yes/no) → external-data run (yes/no).
- `gif.spec.js` becomes browser-agnostic: "GIF slides animate on the stage" runs in `firefox` and `chromium` on the fixture deck, plus external decks when available.
- The Chrome-only freeze guard moves to `gif-chrome.spec.js`, run only by a new `chrome` project (`channel: 'chrome'`). It skips with a reason when Google Chrome is missing, and CI runs it as step 11.
- Find out whether the freeze reproduces in CI's Chrome: push a **throwaway** branch with `unfreezeGifs` disabled, link its CI run in the PR, then delete the branch. Record the result ("guard effective in CI: yes/no") in `docs/E2E_COVERAGE.md`. This decides rule G.
- `tests/e2e/errors.spec.js`:
  - worker crash path: `page.route` serves a broken worker script → the error is shown and the next valid file loads
  - the diagnostics panel shows the fixture's diagnostic, if T4 produced one
- Fix any Firefox-specific product bug found. None is expected from the spike.

**Acceptance criteria:**
1. Every feature in the coverage table has at least one test that runs and passes in the CI `firefox` project, and in `chromium`. Large-deck responsiveness runs in CI on the largest corpus deck. The tester runs it on the IES deck in Firefox and records the gaps (converting < 1000 ms, displaying < 3000 ms).
2. The fixture GIF animates in Firefox and Chromium in CI. IES GIF slides 3, 4, 7, 8 animate in Firefox (tester, with the drive).
3. The `chrome` project runs in CI and is green. The PR links the throwaway run and states whether it failed with the fix disabled.
4. `src/gifFix.js` is unchanged, or rule G applies.
5. CI green.

**Files:** `tests/e2e/gif.spec.js`, `tests/e2e/gif-chrome.spec.js` (new), `tests/e2e/errors.spec.js` (new), `playwright.config.js`, `.github/workflows/ci.yml` (chrome step), `docs/E2E_COVERAGE.md` (new), `src/*` only for a Firefox bug (explain).
**Depends on:** T4.
**Test approach:** e2e (CI: firefox, chromium, chrome); tester runs external-data checks in Firefox.

### T6 — e2e reliability

**Goal:** the e2e suite passes 3 CI runs in a row with no failures and no flakes.

**Build:** find and fix the causes; do not mask them.
- Known suspects:
  - Chromium worker load failures after an in-page reload (D1 should already fix them; confirm)
  - Chromium `Target crashed` in the screenshot-heavy parity test and when the presenter window closes (seen in the architect's arm64 container; check on CI)
  - fixed `waitForTimeout` sleeps in the navigation loops
  - load from the large deck running in parallel with other tests
- Fixes:
  - replace sleeps with polling on state
  - run external-deck tests serially (`describe.configure({mode: 'serial'})` or a 1-worker tag)
  - set per-test timeouts
- Remove all rule-H quarantines.

**Acceptance criteria:**
1. Three consecutive CI runs on the **same head commit** of the T6 PR (via `workflow_dispatch` or re-run) are all green. The Playwright JSON stats show `unexpected: 0` and `flaky: 0` for every project. The run URLs are in the PR body.
2. `grep -rn "test.fixme\|test.skip" tests/e2e` finds only external-data skips, missing-Chrome skips and the browser-specific skips in the GIF specs.
3. The tester runs the full Firefox suite with `INTERPOINT_TEST_DATA` set 3 times in a row in the sandbox with 0 failures, and summarises the runs.
4. The CI job finishes in ≤ 10 min (if not, see Q2).

**Files:** `tests/e2e/*.spec.js`, `tests/support/*`, `playwright.config.js`, `.github/workflows/ci.yml` (only if needed), `src/*` only for real product bugs (explain each).
**Depends on:** T5.
**Test approach:** repeated CI runs plus local Firefox runs with external data.

### T7 — README

**Goal:** README states the supported browsers and how to run the tests in Firefox.

**Build:** sections for:
- Supported browsers: Firefox latest stable desktop is primary; Chrome and Edge are secondary; Safari is best effort.
- Install: `npm ci`, `npx playwright install firefox chromium`.
- Running tests: unit; e2e in Firefox (`npm run e2e:firefox`) and Chromium; the Chrome GIF guard (needs Google Chrome); `E2E_DEV=1`.
- Test data: `INTERPOINT_TEST_DATA`, with the owner's path quoted as `export INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"`, and the never-copy rule.
- `npm run bench` and `npm run fixtures`.
- What CI runs.
- Links to SPEC, ROADMAP and PLAN.

Remove the outdated "Playwright (Chromium…)" line.

**Acceptance criteria:**
1. The tester follows the README from a fresh clone in the sandbox: install, unit, Firefox e2e (with and without the variable) all work as written.
2. Every command in the README exists in `package.json`.

**Files:** `README.md`.
**Depends on:** T6. **Parallel with:** T8 or T9.
**Test approach:** manual walkthrough by the tester. Docs-only, so no CI run.

---

## 6. Phase 3 tasks (persistence and deck library)

ROADMAP Phase 3 gate items, each verified in Firefox (and in Chromium where automated):

- **G3.1** Import → reload → the deck opens with the same slide count and the same look (T11).
- **G3.2** Media plays after a reload (T11).
- **G3.3** Deleting a deck frees its media, with no orphaned blobs (T8 unit, T12 e2e).
- **G3.4** An exported HTML file opens offline in a fresh browser and presents correctly (T13).

### T8 — Storage module behind a boundary

**Goal:** an IndexedDB store that implements the §3.3 data model behind the `src/store/` API. No UI work.

**Build:**
- `src/store/store.js`: the API as JSDoc typedefs, plus `openStore()`.
- `src/store/idb.js`: the backend, using `idb` 8.x.
- `src/store/ids.js`: `newId()` = `crypto.randomUUID()`.
- `src/store/schema.js`: record builders and validation; `bytes` per deck = sum of media sizes + HTML + CSS lengths.
- `deleteDeck` does the sweep GC (D13) in one transaction. `usage()` returns per-deck bytes, the total, and `navigator.storage.estimate()` when available.
- `tests/unit/store.contract.js` (behaviour tests as a function of a store factory) and `tests/unit/store.idb.test.js`, which runs them with `fake-indexeddb`.

**Acceptance criteria (unit, Node):**
1. Save → get round trip keeps slide order, HTML, notes, player entries, CSS and media bytes and MIME.
2. Ids are unique UUIDv4. `rename` updates `title`, `updatedAt` and `rev`, and the change survives re-opening the DB.
3. `deleteDeck` removes the deck and its slides. Media and stylesheets shared by two decks survive deleting one and are gone after deleting both. After any sequence of saves and deletes, every media and stylesheet record is referenced by some slide (**G3.3 at unit level**).
4. A failing transaction (simulated quota error) leaves no partial deck.
5. `grep -rn "indexedDB\|from 'idb'" src` matches only `src/store/`.

**Files:** `src/store/store.js`, `src/store/idb.js`, `src/store/ids.js`, `src/store/schema.js` (all new), `tests/unit/store.contract.js`, `tests/unit/store.idb.test.js` (new), `package.json` (`idb` dependency, `fake-indexeddb` devDependency), `package-lock.json`.
**Depends on:** T6. **Parallel with:** T7 or T9.
**Test approach:** unit (Vitest + fake-indexeddb). The real browser path is covered by T11/T12 e2e in Firefox.

### T9 — Worker returns media as separate Blobs (no UI change)

**Goal:** the conversion can output slide HTML with `ipmedia:<uuid>` placeholders plus a media list. The default output stays exactly as today.

**Build:**
- `src/render.js` (pure, Node-testable): `renderDeck(bytes, {media: 'inline' | 'separate'})` wraps `loadPresentation` → `renderSlides`.
- With `'separate'`, its `mediaUrl`:
  - converts bytes with the library's `toWebImage` (D11)
  - gives each media part a `newId()`
  - returns `ipmedia:<id>`
  - collects `{id, mime, bytes}`
- It returns per-slide `mediaIds`, and CSS media ids if any.
- `unfreezeGifs` runs in both modes. `gifFix.js` gains an option to recognise GIF placeholders (by the media's MIME). The `data:image/gif` behaviour is unchanged.
- `convert.worker.js` calls `renderDeck` and transfers media bytes as `ArrayBuffer`s. The app keeps using `'inline'` until T10.

**Acceptance criteria (unit):**
1. `'inline'` output is byte-identical to today's worker output for every corpus deck.
2. `'separate'` output for every corpus deck:
   - slide HTML contains no `data:image/`, `data:video/` or `data:audio/` (CSS may keep inline embedded fonts; the PR lists what stays inline)
   - the placeholder ids and the media list match one-to-one
   - each media part's bytes equal the library's bytes after `toWebImage`, with EMF/WMF delivered as SVG (use the builder's `emf()` if no corpus deck has one)
   - the fixture GIF slide gets the GIF rewrite
3. Existing `gifFix` tests pass unchanged.
4. CI green (no UI change).

**Files:** `src/render.js` (new), `src/convert.worker.js`, `src/convertClient.js`, `src/gifFix.js`, `tests/unit/render.test.js` (new), `tests/unit/gifFix.test.js`.
**Depends on:** T6. **Parallel with:** T7 or T8.
**Test approach:** unit; e2e regression in CI.

### T10 — Sandboxed media loader (stage, thumbnails, presenter)

**Goal:** the app shows decks with media as Blobs via the in-frame loader (D10), so large decks no longer push about 100 MB of data URIs through the iframe and thumbnails no longer duplicate media.

**Build:**
- `src/frame.js`:
  - `mountDoc(iframe, {html, media, onReady})`
  - one loader document per page; it accepts exactly one `{html, media}` message, only from `parent`
  - the loader makes its own object URLs, substitutes the placeholders and writes the document with `document.open/write/close`
  - nothing is evaluated from the message
- `viewer.js` shows `{html, media}` through it; the bridge and per-deck token stay as they are.
- `thumbnails.js` and `slideDocs.js` mount one-slide documents with only that slide's media.
- The presenter receives `doc: {html, media}` (D12), validated in `sync.js`.
- `main.js` switches to `'separate'`. `?legacy` is unchanged.
- Sandbox attributes are unchanged.

**Acceptance criteria:**
1. All existing e2e pass in Firefox and Chromium, including assembler parity (Blob media vs the legacy data-URI reference, ≤ 0.2 % differing pixels per slide) and the sandbox checks (no `allow-same-origin`, no converted HTML in the app's DOM).
2. New `tests/e2e/media.spec.js` (fixture deck), checked inside the stage, a thumbnail and the presenter slide through Playwright `frame.evaluate`:
   - every `<img>` and SVG `<image>` uses a `blob:` URL and has loaded (`naturalWidth > 0`)
   - the document contains no `data:image/` for picture media
   - the GIF animates
3. Unit tests for `frame.js` message handling and the `sync.js` slide-doc validation (rejects non-Blob media, non-UUID keys, non-string HTML).
4. IES in Firefox (tester, with the drive): opens, all 16 slides navigate, GIF slides animate. The display frame gap and time to usable are recorded before and after this change. The display gap must stay < 3000 ms and should improve on the 1067 ms baseline in §2.
5. Rule G satisfied (Chrome guard green and shown effective, or owner checklist O1 done).

**Files:** `src/frame.js` (new), `src/viewer.js`, `src/thumbnails.js`, `src/slideDocs.js`, `src/presenter.js`, `src/sync.js`, `src/main.js`, `presenter.html` (if needed), `tests/unit/frame.test.js` (new), `tests/unit/presenter.test.js`, `tests/unit/thumbnails.test.js`, `tests/e2e/media.spec.js` (new), `tests/e2e/presenter.spec.js`.
**Depends on:** T9.
**Owner approval before merge:** **conditional (rule G).** Needed only if T5 found the CI Chrome guard ineffective; then the owner runs O1.
**Test approach:** e2e in CI (firefox, chromium, chrome), unit, and a tester run with external data in Firefox.

### T11 — Save imports and reopen after reload

**Goal:** an imported deck is saved and comes back after a reload. Covers gates G3.1 and G3.2.

**Build:**
- After a successful (non-legacy) import, `store.saveImport(...)`, then open the deck **from the store**: one code path for "just imported" and "reloaded".
- A small `src/deckSession.js` does store → assembler → viewer, sidebar and presenter.
- The URL becomes `?deck=<id>#slide-N` (`history.replaceState`). On load, `?deck=<id>` opens that deck. An unknown id shows "Deck not found" and the empty stage.
- If saving fails (quota, IndexedDB unavailable), the deck is still presented from memory and the status warns "not saved".
- Request `navigator.storage.persist()` once after the first successful save (see Q3).
- Move the screenshot helper out of the parity spec into `tests/support/shots.js` for reuse.

**Acceptance criteria (e2e, Firefox and Chromium in CI):**
1. **G3.1:** for every corpus deck, import → capture every slide → reload → same slide count, and every slide within 0.2 % differing pixels. GIF slides are skipped from the pixel compare and listed.
2. **G3.2:** fixture deck after reload:
   - every picture loaded
   - the GIF animates
   - the audio element plays: muted `play()` → `currentTime` > 0.2 s within 3 s
3. `?deck=<id>#slide-3` opens slide 3 after a reload. An unknown id shows the message and the app keeps working.
4. A simulated save failure (stubbed store) shows the warning and the deck still presents.
5. IES in Firefox (tester, with the drive): import → reload → 16 slides, GIFs animate; time to usable after reload recorded.

**Files:** `src/deckSession.js` (new), `src/main.js`, `index.html`, `tests/e2e/persistence.spec.js` (new), `tests/support/shots.js` (new), `tests/e2e/assembler-parity.spec.js` (use the helper).
**Depends on:** T8, T10.
**Test approach:** e2e in CI; tester external-data run in Firefox.

### T12 — Library view

**Goal:** list, open, rename and delete decks, and see storage use. Covers gate G3.3 end to end.

**Build:**
- `src/library.js` is a plain DOM module that talks only to the store API. It shows each deck's title, slide count, size and last update, with Open, Rename (inline; Enter saves, Esc cancels) and Delete (with confirm).
- Storage use: the total, per deck, and the browser's estimate.
- Shown on start when no deck is open, and via a "Library" toolbar button.
- Keyboard reachable, with accessible names on every control.

**Acceptance criteria (e2e, Firefox and Chromium):**
1. Import two decks → the library lists both with correct titles and slide counts. Rename one → the new name survives a reload. Each opens correctly.
2. **G3.3:** delete deck A, then read the IndexedDB from the page:
   - no media or stylesheet record is unreferenced
   - A's records are gone
   - deck B still opens with its media loaded
   - the same holds after a reload
3. The storage total equals the sum of per-deck sizes and drops after a delete.
4. Every action works with Tab and Enter only.

**Files:** `src/library.js` (new), `index.html`, `src/main.js`, `tests/e2e/library.spec.js` (new), `tests/unit/library.test.js` (new; size formatting and sorting).
**Depends on:** T11.
**Test approach:** e2e in CI; unit for pure helpers.

### T13 — Export a deck as standalone HTML

**Goal:** download a deck as one `.html` file that presents offline. Covers gate G3.4.

**Build:**
- `src/export.js`: `exportDeckHtml(deckData)` builds the document with `assembleDeck`. Placeholders become `data:` URIs from the Blobs, the player is included, and the bridge and external references are not.
- Download via `<a download="<title>.html">`.
- Export buttons in the library row and the viewer toolbar.

**Acceptance criteria:**
1. **G3.4 (e2e, Firefox and Chromium):** export the fixture deck and one other corpus deck, then open each downloaded file via `file://` in a **new browser context** with `setOffline(true)`:
   - the player's slide count equals the deck's
   - keyboard Next/Prev reach the last slide and back
   - all images loaded and the GIF animates
   - no `http(s):` or `blob:` request from the parent app is made
2. Unit: no `ipmedia:` remains in the output; the title is escaped; it is a single document.
3. IES export (tester, Firefox, with the drive): the file size is recorded and the file opens and presents offline.

**Files:** `src/export.js` (new), `src/library.js`, `index.html`, `src/main.js`, `tests/e2e/export.spec.js` (new), `tests/unit/export.test.js` (new).
**Depends on:** T12.
**Test approach:** e2e in CI; unit; tester run with external data.

### T14 — Phase 3 gate run and handoff

**Goal:** record that Phase 3 meets its gate in Firefox, with evidence.

**Build:**
- `logs/PHASE3_HANDOFF.md`, in the format of the Phase 2 handoff: what exists, design decisions, a gate table (G3.1–G3.4 → test names + CI run URL + Firefox/Chromium results + IES numbers), and known gaps.
- README: a short section on the library, export and storage.
- Update `docs/E2E_COVERAGE.md`.

**Acceptance criteria:**
1. Each gate item has a passing test in the CI `firefox` project on `main`'s latest head, linked.
2. The IES Firefox runs (import, reload, GIFs, delete, export) are reported with numbers.
3. Known gaps are listed, including anything Chromium-only or Safari observations.

**Files:** `logs/PHASE3_HANDOFF.md` (new), `README.md`, `docs/E2E_COVERAGE.md`.
**Depends on:** T13.
**Test approach:** review of evidence. Docs-only, so no CI run. The owner's hands-on check O2 (§9) is optional and does not block the merge.

---

## 7. Later work (not broken into tasks yet)

These come after Phase 3, in order. Scope and test gates are in `logs/ROADMAP.md` §4, and each gate must pass in Firefox (SPEC §5). Each phase gets its own plan.

- **Phase 4 — Slide management within a deck:** reorder (drag), delete, duplicate, hide/unhide, rename, undo/redo; player data rebuilt from `slideIds`. Builds on `src/store/` (`rev`, slide records owned by one deck). Note: `stage.customShows` refers to slide indices and needs a rule when slides move.
- **Phase 5 — Add slides from another PPTX:** per-import `idPrefix`, CSS scoping, mixed 4:3/16:9 letterboxing, fonts. Uses shared stylesheets and media (D13 sweep GC already handles sharing).
- **Phase 6 — HTML slides:** CodeMirror editor, DOMPurify, starter templates; included in export.
- **Phase 7 — Light editing:** notes, text in place, move/resize, convert to HTML slide; undo/redo.
- Phases 8 (hosting/sharing) and 9 (PDF/PPTX export) stay out of scope (SPEC §7).

---

## 8. Risks

| # | Risk | Mitigation |
| --- | --- | --- |
| K1 | The Chrome GIF freeze may not reproduce in Chrome on CI's Linux runner, so CI could not guard the Phase 2 fix | T5 measures it; rule G falls back to owner checklist O1 |
| K2 | Chromium crashes seen in the architect's arm64 container may also happen on CI x64 | T1 quarantine (rule H), T6 fixes; Firefox, the primary browser, was stable |
| K3 | `document.open/write` in the loader is an old API | It works in both browsers today (§2). Fallback: the bridge rewrites `src`/`href`/`style` after parse. The task stays the same, only `frame.js` changes |
| K4 | Firefox storage is "best effort" and can be evicted under disk pressure; Firefox asks the user before granting persistent storage | Request `persist()` once (Q3); the library shows storage use; a failed save never loses the open deck |
| K5 | The per-iframe CSS string (embedded fonts) is still copied for each thumbnail | Measured in T10 on IES; if it is large, cache the stylesheet in the loader by id in a later task |
| K6 | Docs-only PRs skip CI (`paths-ignore`); if `ci` becomes a required check on `main`, they cannot merge | Q4 |
| K7 | The e2e suite plus browser setup may exceed the 10-minute job limit | T1 and T6 measure it; Q2 |
| K8 | The vendored builder used for the fixture deck is test code of the library and may change on a library upgrade | The generated deck is committed; regeneration is only needed on purpose |

---

## 9. Owner checklists

**O1 — Chrome GIF check (only when rule G requires it; at most T10).** On your Mac with the drive mounted, in the PR's branch:
1. `npm ci && npx playwright install firefox chromium`
2. `INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=chrome` → passes (it uses your installed Google Chrome).
3. Or by hand: `npm run dev`, open the IES deck in **Google Chrome** and in **Firefox**. Slides 3, 4, 7 and 8 must animate in both.
4. Reply "O1 ok" on the PR (or describe what you saw).

**O2 — Phase 3 hands-on (optional, after T14; does not block):** in Firefox, import the IES deck, quit and reopen Firefox, and check it is in the library, opens on the right slide with `?deck=…#slide-5`, and its GIFs move. Export it, open the file with Wi-Fi off, then delete the deck and see the storage figure drop.

---

## 10. Open questions for the owner (with proposed answers)

| # | Question | Proposed answer |
| --- | --- | --- |
| Q1 | Should the store also keep the original `.pptx` bytes (so decks can be re-converted after a library upgrade)? | **No** for Phase 3. It roughly doubles storage. Keep `fileName` in each slide's `origin`; re-import the file if needed |
| Q2 | If the CI job cannot fit in 10 minutes, may it go to 15? The repo is public, so minutes are free | **Yes**, raise to 15 only with measured evidence in T1 or T6 |
| Q3 | Firefox asks the user before granting persistent storage. Should InterPoint ask once after the first saved deck? | **Yes**, once; if refused, the library shows a one-line note that the browser may clear decks under disk pressure |
| Q4 | Will you make `ci` a required status check on `main` after T1 merges? Docs-only PRs (no CI run) then need an exemption in the merge automation | **Yes**, require `ci`; the merge automation treats docs-only PRs as review-only |
| Q5 | Importing the same file twice: a new deck each time, or replace the existing one? | **A new deck each time** (no dedupe in Phase 3); the library shows dates so duplicates can be deleted |
| Q6 | What should the app show on start: the library, or the last opened deck? | **The library** when decks exist, otherwise the drop zone; `?deck=…` links open a deck directly |
| Q7 | SPEC gap 7 (diagnostics panel, worker crash, the player's own fullscreen button): how much to cover now? | Worker crash and diagnostics in T5 (cheap); the player's own fullscreen button stays a manual check (fullscreen from inside the sandbox is unreliable headless) |
| Q8 | Should CI add Playwright WebKit as a stand-in for Safari? | **No.** Linux WebKit is not Safari, and SPEC makes Safari best effort; report Safari issues found by hand |
