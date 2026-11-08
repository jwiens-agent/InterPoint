# InterPoint — Development Roadmap

**Version:** 0.1 (draft for review)
**Date:** 2026-11-07
**Status:** Proposed — nothing built yet

---

## 1. Purpose

InterPoint is a web page that hosts slide decks for presentation. It starts as a viewer: import a `.pptx`, page through the slides. It grows into a deck manager: rearrange slides, pull slides in from other `.pptx` files, and write new slides directly in HTML.

**Working rule (from the project instructions):** build one step at a time, and test each component before moving to the next. Every phase below ends with a **test gate**: a list of checks that must pass before the next phase starts.

---

## 2. Current project state

| Item | State |s
| --- | --- |
| Project docs | None. This roadmap is the first. |
| Code | None. |
| Required library | PPTX2HTML ([github.com/g21589/PPTX2HTML](https://github.com/g21589/PPTX2HTML)), MIT licence. |

### 2.1 What PPTX2HTML is today

Most web pages about this library describe the old 0.2.x version (last changed in 2017), which handled only basic text, pictures, simple charts and tables. **The repository has since been fully rewritten.** The current code (v1.0.0, last commit 24 Oct 2026) is a different tool:

- Pure ES-module JavaScript with **no runtime dependencies**. It runs in the browser and in Node 18+.
- High-fidelity rendering: all preset shapes, themes, masters and layouts, tables, charts, SmartArt, media, embedded fonts, and EMF/WMF pictures.
- **A built-in player** that runs animations and all slide transitions, with keyboard, click, wheel and swipe navigation, fullscreen, and speaker notes.
- `diagnostics` output that lists everything it approximated or skipped.

Checked on 2026-11-07 by cloning the repo and running it on its sample decks:

- 35 of 36 unit tests passed. The one failure (`image.test.mjs`) is probably caused by dev dependencies I didn't install (`pngjs`). Phase 0 confirms this.
- `loadPresentation` → `renderSlides` returns **one HTML string per slide**, plus shared CSS and player data. This is what makes slide-level management possible.

### 2.2 Library API this roadmap relies on

| API | Returns | Used in |
| --- | --- | --- |
| `convert(bytes, opts)` | Complete HTML document + model + diagnostics | Phase 1 (fastest path to a working viewer) |
| `loadPresentation(bytes, opts)` | Presentation model: slides, elements, timing, transitions, notes, media | Phase 2 onward |
| `renderSlides(model, opts)` | `{ slides: string[], css, data }` | Phase 2 onward (our own shell) |
| `playerData(model)` | Player JSON: width, height, per-slide timing/transition | Phase 2 onward |
| `Player` (`pptx2html/player`) | Runtime player bound to a `.pp-deck` element | Phase 2 onward |
| Option `mediaUrl(media, store)` | Lets us store pictures/video as files instead of inline data URIs | Phase 3 |
| Option `idPrefix` | Prefix for generated element ids | Phase 5 (merging decks) |

---

## 3. Guiding architecture

```
┌──────────────────────────── InterPoint (browser) ────────────────────────────┐
│                                                                             │
│  UI shell            Deck library           Viewer / Presenter              │
│  (import, sidebar,   (decks, slides,        (PPTX2HTML Player in a          │
│   editor panels)      order, metadata)       sandboxed stage)               │
│        │                    │                        ▲                      │
│        ▼                    ▼                        │                      │
│  Import worker ──► Slide store (IndexedDB) ──► Deck assembler               │
│  (PPTX2HTML runs        slides, CSS,            (builds .pp-deck DOM +      │
│   off the UI thread)    media blobs, notes       player data from the       │
│                                                  current slide order)       │
└─────────────────────────────────────────────────────────────────────────────┘
                     (Phase 8, optional: server for hosting & sharing)
```

**Core idea:** after import, a deck is not a `.pptx` anymore. It is an **ordered list of independent slide records**. Each record holds its own HTML, CSS, player timing data, notes and media references. The viewer *assembles* a deck from that list each time it is shown. Reordering, deleting, inserting from another file, and adding HTML slides then all become operations on a list.

### 3.1 Proposed data model

```text
Deck
  id, title, createdAt, updatedAt
  width, height                 // stage size (e.g. 1280×720)
  slideIds: string[]            // order = presentation order

Slide
  id
  source: 'pptx' | 'html'
  origin: { fileName, deckImportId, originalIndex } | null
  html: string                  // <section class="pp-slide">…</section>
  cssId: string                 // shared stylesheet record (one per import)
  player: { timing, transition, hidden }   // entry for playerData.slides[]
  width, height                 // native size (for scaling when decks differ)
  notes: string
  mediaIds: string[]
  thumbnail: Blob | null
  title: string

Stylesheet   { id, css }            // one per imported file
Media        { id, mime, blob }     // pictures, audio, video
```

### 3.2 Default technology choices (to confirm)

| Concern | Proposal | Why |
| --- | --- | --- |
| Language/build | Vanilla JS (ES modules) + Vite | Matches the library; small; easy to test step by step |
| Library delivery | Vendor PPTX2HTML at a pinned commit | The npm page still shows the old version; pinning protects us from a rewrite mid-project |
| Storage | IndexedDB (via `idb`) | Keeps decks and media after a reload, with no server needed early on |
| Unit tests | Vitest | Fast, works with Vite |
| UI/E2E tests | Playwright | The library already verifies itself with Playwright/Chromium |
| HTML editor (Phase 6) | CodeMirror 6 | Lightweight code editor with live preview |
| Sanitising (Phase 6) | DOMPurify | User HTML must not run arbitrary script in the app |

---

## 4. Phased roadmap

Each phase lists **Goal**, **Scope**, **Out of scope**, and its **Test gate**. A phase is done only when every gate item passes.

### Phase 0 — Foundation and library spike

**Goal:** prove the library works in our setup before building on it.

Scope:
- Create the repo: Vite app, Vitest, Playwright, lint/format, README.
- Vendor PPTX2HTML at a pinned commit; build its `dist/` bundles.
- Assemble a test corpus: the library's `samples/*.pptx`, plus 3–5 real decks of our own (16:9, 4:3, one with video, one with embedded fonts, one large deck).
- Spike: run `convert()` **inside a Web Worker** (it is synchronous and would freeze the page on large files).

Test gate:
- [ ] All library unit tests pass with dev dependencies installed, or the failure is understood and written down.
- [ ] `convert()` runs in a Web Worker and returns HTML for every corpus deck.
- [ ] Conversion time and output size are recorded for each corpus deck (baseline for later phases).
- [ ] `npm test` and `npm run e2e` run green on an empty app shell.

### Phase 1 — Import a PPTX and navigate (MVP)

**Goal:** a user picks a `.pptx` and presents it in the browser.

Scope:
- File picker and drag-and-drop for `.pptx`, `.ppsx`, `.potx`.
- Convert in the worker with `convert(bytes, { mode: 'deck' })`; show a progress state.
- Show the result in a **sandboxed iframe** (`srcdoc` or Blob URL).
- Navigation using the built-in player: next/previous, Home/End, click, keyboard, swipe, fullscreen.
- App toolbar: Prev / Next buttons, "slide n of N", Fullscreen. These call `window.pptxPlayer.next()/prev()/goto()/state()` inside the iframe.
- Clear errors for non-PPTX or corrupt files; a collapsible **Diagnostics** panel listing what the library approximated.

Out of scope: saving, thumbnails, editing.

Test gate:
- [ ] Every corpus deck imports and shows slide 1.
- [ ] Toolbar and keyboard navigation reach every slide, first to last and back.
- [ ] Slide counter matches the deck's slide count (hidden slides handled as the player does).
- [ ] An invalid file shows an error message and the app keeps working.
- [ ] A large deck does not freeze the page during conversion.
- [ ] Playwright E2E covers: import → next ×N → end → previous → fullscreen.

### Phase 2 — Our own viewer shell

**Goal:** stop showing the library's ready-made page; assemble the deck ourselves. Every later phase needs this.

Scope:
- Switch to `loadPresentation` → `renderSlides` + `playerData`.
- **Deck assembler:** takes an ordered slide list and builds the `.pp-deck` DOM + player data, then starts `Player`.
- Thumbnail sidebar (scaled slide HTML or rendered images); click to jump.
- Speaker-notes panel; optional presenter view in a second window, kept in sync.
- URL deep links (`#slide-3`).

Test gate:
- [ ] Assembled output looks the same as Phase 1 output for every corpus deck (Playwright screenshot comparison within tolerance).
- [ ] Animations and transitions still play.
- [ ] Clicking a thumbnail opens that slide; the presenter window follows the main window.
- [ ] Unit tests cover the assembler: N slides in → N sections + N player entries, in the same order.

### Phase 3 — Persistence and deck library

**Goal:** imported decks are still there after a reload; more than one deck can be held.

Scope:
- IndexedDB store implementing the data model in §3.1.
- Use the `mediaUrl` hook to save pictures and video as Blobs instead of inline data URIs, then load them as object URLs.
- Library page: list decks, open, rename, delete, see storage use.
- Export a deck as a standalone `.html` file.

Test gate:
- [ ] Import → reload → the deck opens with the same slide count and the same look.
- [ ] Media plays after a reload.
- [ ] Deleting a deck frees its media (no orphaned blobs).
- [ ] An exported HTML file opens offline in a fresh browser and presents correctly.

### Phase 4 — Slide management within a deck

**Goal:** basic deck editing without changing slide content.

Scope:
- Drag to reorder in the sidebar; delete; duplicate; hide/unhide; rename slide title.
- Undo/redo stack for these operations.
- Slide order and player data are rebuilt together from `slideIds` (one source of truth).

Test gate:
- [ ] Each operation changes the presented order exactly as expected (E2E).
- [ ] Animations still apply to the correct slide after reordering.
- [ ] Undo/redo restores the exact previous order.
- [ ] Changes survive a reload.

### Phase 5 — Add slides from another PPTX

**Goal:** combine slides from several presentations into one deck.

Scope:
- "Insert from PPTX": import a second file, show its slides in a picker, choose one or more, choose where they go.
- **Id collisions:** the library generates ids from slide numbers (e.g. `slide-1`, `s0-s-2-8`), so two decks will clash. Fix: a unique `idPrefix` per import, and re-number section ids when assembling.
- **CSS scoping:** each import's stylesheet is scoped (e.g. wrap it under a per-import class) so decks don't restyle each other.
- **Mixed sizes:** the player takes one width/height per deck. Slides with a different native size (4:3 into 16:9) are scaled to fit and letterboxed inside their section.
- Fonts: carry embedded fonts across with the inserted slides.

Test gate:
- [ ] Insert slides from deck B into deck A at the start, middle and end; every slide looks the same as it did in its original deck.
- [ ] No duplicate element ids in the assembled DOM (automated check).
- [ ] Deck A's look does not change after inserting deck B's slides (screenshot comparison).
- [ ] A 4:3 slide inside a 16:9 deck is centred and fully visible.
- [ ] Animations on inserted slides still play.

### Phase 6 — Add slides directly from HTML

**Goal:** write a new slide in HTML without PowerPoint.

Scope:
- "New HTML slide": blank or from a few starter templates (title, title + bullets, image + caption, full-bleed embed).
- Split-pane editor (CodeMirror) with live preview at the deck's stage size.
- The app wraps the content in `<section class="pp-slide">` and adds a player entry with no animations (`timing: null, transition: null`).
- **Security:** sanitise with DOMPurify; the viewer stays in a sandboxed iframe; allow-list for embeds (e.g. video, iframes from approved sites).
- Optional deck theme variables (fonts, colours) so HTML slides can match imported ones.

Test gate:
- [ ] An HTML slide can be added, edited, reordered and presented alongside PPTX slides.
- [ ] A `<script>` tag or `onerror=` handler in user HTML is removed or does not run.
- [ ] The preview matches the presented slide.
- [ ] HTML slides survive reload and are included in standalone HTML export.

### Phase 7 — Light editing of existing slides

**Goal:** fix small things in converted slides without going back to PowerPoint.

Scope (in order of value and effort):
1. Edit speaker notes.
2. Edit text in place (contenteditable on text elements).
3. Move/resize/delete elements on a slide.
4. Open any slide's HTML in the Phase 6 editor ("convert to HTML slide").

Note: edits change the stored HTML only. **They are not written back to a `.pptx`** (see §5).

Test gate:
- [ ] Edits persist and present correctly.
- [ ] Editing text on one slide does not affect other slides.
- [ ] Undo/redo covers content edits.

### Phase 8 — Hosting and presenting (optional, needs a decision)

**Goal:** decks live on a server and can be shared and presented remotely.

Possible scope: user accounts, server storage, share/view-only links, an audience "follow the presenter" mode (WebSocket), basic access control.

Test gate: set when the phase is approved.

### Phase 9 — Export (stretch)

| Export | Difficulty | Notes |
| --- | --- | --- |
| Standalone HTML | Done in Phase 3 | — |
| PDF | Medium | Print stylesheet in list mode, one slide per page |
| PPTX | High | Not offered by PPTX2HTML. Original PPTX slides could be copied across at the package level; HTML slides would need a separate generator (e.g. PptxGenJS) and would only be approximate |

---

## 5. Key risks and decisions

| # | Risk / decision | Impact | Plan |
| --- | --- | --- | --- |
| R1 | Conversion is **one-way** (PPTX → HTML) | Edited decks can't simply be saved back to `.pptx` | Accept for Phases 1–8; treat PPTX export as a separate stretch item |
| R2 | Library was rewritten recently (v1.0.0, Oct 2026) and may change quickly | Breaking changes, new bugs | Pin a commit; upgrade on purpose with the corpus as a regression check |
| R3 | `convert()` is synchronous | UI freezes on big decks | Web Worker from Phase 0 |
| R4 | Element ids and CSS clash when decks are merged | Broken styling and animations | Per-import `idPrefix` + CSS scoping (Phase 5) |
| R5 | Player assumes one stage size | Mixed 4:3 / 16:9 decks | Scale and letterbox per slide (Phase 5) |
| R6 | Inline data URIs make large decks heavy | Slow loads, storage limits | `mediaUrl` → Blobs in IndexedDB (Phase 3) |
| R7 | User HTML and PPTX hyperlinks can run script | Security | Sandboxed iframe + DOMPurify (Phases 1 and 6) |
| R8 | Browser storage limits | Large video decks may not fit | Show storage use; consider a server (Phase 8) |

---

## 6. Open questions

1. **Browser-only or server-backed?** This plan stays browser-only until Phase 8. If decks must be shared between people or devices early, the server moves up to follow Phase 3.
2. **Framework: DECIDED (2026-11-08) — vanilla JS (ES modules) + Vite, no UI framework.** Applies to all phases. Revisit only if the user asks.
3. **Who uses it?** One presenter on one machine, or a team that shares decks? This decides how much of Phase 8 is needed.
4. **Target browsers:** proposed latest Chrome, Edge, Firefox and Safari.

---

## 7. Next step

Approve or adjust this roadmap, then start **Phase 0**: repo scaffold, pinned library, test corpus, and the Web Worker spike.
