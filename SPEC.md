# InterPoint — Product Spec

**Status:** draft for owner approval (owner answers to the open questions applied)
**Date:** 2026-12-08
**Sources:** `logs/ROADMAP.md` (the product roadmap, still the plan), `logs/PHASE1_HANDOFF.md`, `logs/PHASE2_HANDOFF.md`, and the code at `main` 41b490c.

This spec covers the team taking over an existing project. It records the current state, sets the goals for the next stretch of work, and fixes the rules the team works by. The phase-by-phase scope and test gates in `logs/ROADMAP.md` stay in force; this spec does not repeat them.

---

## 1. Problem

The owner wants a web page that hosts slide decks: import a `.pptx`, present it in the browser, and over time manage decks (reorder slides, combine slides from several files, write new slides in HTML, light editing). Earlier development history is lost except for the docs in `logs/`, so the team must work from the repo and those docs.

## 2. Users

- **Now:** one presenter (the owner) on one machine.
- **Later:** a team that shares decks. Do not build sharing yet (roadmap Phase 8 stays unscheduled), but do not make design choices that would block it. For example, use stable ids for decks and slides, and keep storage behind a module boundary so a server store could replace or sit beside IndexedDB later.

## 3. Current state (verified 2026-12-08)

- Vanilla JS (ES modules) + Vite, no UI framework (decided 2026-11-08; keep it).
- PPTX2HTML vendored and pinned at `c8a96eb` (v1.0.0) in `vendor/PPTX2HTML` (see `vendor/VENDOR.md`). The vendored library is not modified.
- **Roadmap Phases 0, 1 and 2 are done.** The app has:
  - import with conversion in a Web Worker
  - a sandboxed viewer, plus its own deck assembler (`loadPresentation` → `renderSlides`)
  - a thumbnail sidebar, a notes panel and `#slide-N` deep links
  - a presenter window synced over `BroadcastChannel`
  - a fix that makes animated GIFs play in Chrome
- **Phase 3 (persistence and deck library) has not started.** There is no storage code.
- Checks: `npm test` 50/50 pass, `npm run lint` clean, `npm run build` OK. The e2e suite (49 Playwright tests) was not re-run during takeover.
- **No CI.** Default branch is `main` (renamed from `master`). The repo is public.

### Known gaps carried from the Phase 2 handoff

1. Only Chromium has been tested. Firefox and Safari behavior is unchecked, including the presenter window and `BroadcastChannel`.
2. `logs/baseline.json` is stale (IES deck now has 16 slides, baseline says 10), so one e2e test fails.
3. Intermittent e2e failures under load on the large deck. Cause unknown.
4. The presenter view shows a static slide (no animations).
5. Media is duplicated across thumbnails on very large decks (fixed by Phase 3's Blob storage).
6. GIF slides are skipped by the screenshot parity test.
7. Diagnostics panel, worker crash path and the player's own fullscreen button are not covered, or only partly covered, by tests.
8. `npm audit`: vite has a high advisory (fixed by a minor update to 7.3.x). vitest, tinypool and cross-spawn are critical. These are dev tooling only, and fixing them needs a major vitest upgrade.
9. The 82 MB IES deck is not in git, so tests that need it skip. It is now on the owner's external drive (see §6, Test data).

## 4. Goals

### G1 — Firefox first

Firefox (latest stable, desktop) is the **primary** browser. Every feature must work in Firefox, and the automated tests must run in Firefox. Chromium-based browsers (Chrome, Edge) are secondary and must keep working. Safari is best effort: report problems found, but they do not block a phase.

### G2 — Make the existing work safe to build on

Before new features:
- Add CI on GitHub Actions, triggered by pull requests. It runs lint, unit tests, build, and the e2e tests in Firefox and Chromium.
- Make the e2e suite reliable in CI.
- Fix the stale baseline.
- Apply the vite security update.

### G3 — Continue the roadmap

Continue with Phase 3, then Phases 4–7 in order. Each phase is done only when its test gate in `logs/ROADMAP.md` passes, and the gate must pass in Firefox.

## 5. Acceptance criteria

### Stabilisation (before Phase 3)

- [ ] A CI workflow runs on every pull request: lint, unit tests, production build, and e2e tests in Firefox and in Chromium. All green on `main`.
- [ ] Every existing feature passes its e2e tests in Firefox:
  - import
  - navigation (toolbar, keyboard)
  - thumbnail sidebar
  - notes panel
  - deep links
  - presenter window sync both ways
  - invalid-file error
  - large-deck responsiveness
  
  Anything that cannot pass is fixed, or written down with the reason and approved by the owner.
- [ ] Animated GIFs play in Firefox in the assembled viewer. The Chrome GIF fix must not break Firefox.
- [ ] The e2e suite passes 3 runs in a row in CI with no failures. Tests that need files not in git (the IES deck, installed Google Chrome) skip cleanly with a printed reason.
- [ ] `logs/baseline.json` matches the current corpus, or the check no longer depends on a committed deck that changes.
- [ ] vite is updated to a patched 7.x. The major vitest upgrade is out of scope unless the architect judges it low-risk.
- [ ] README states the supported browsers and how to run the tests in Firefox.

### Phases 3–7

- [ ] Each phase meets its test gate in `logs/ROADMAP.md`, verified in Firefox (and Chromium where the gate is automated).
- [ ] Phase 3's storage design keeps the future team-sharing path open (see §2).

## 6. Constraints

- Browser-only. No server until Phase 8 is approved.
- Keep vanilla JS + Vite. No UI framework without the owner's approval.
- The vendored PPTX2HTML is pinned. Do not edit it; upgrade only on purpose, with the corpus as a regression check (`vendor/VENDOR.md`). Work around library behavior in our own code, as `src/gifFix.js` does.
- Converted slide HTML never runs in the app's own DOM. It stays in sandboxed iframes (no `allow-same-origin`). User HTML (Phase 6) is sanitised.
- Messages between windows and frames are untrusted and validated (existing rule in `src/sync.js`).
- CI runs on Linux runners (Firefox and Chromium via Playwright). The repo is public, so CI is free, but runs should still be kept lean.
- Dev dependencies go in the project (`npm`). Nothing is installed on the host system.
- Code style: existing ESLint and Prettier config.

### Test data

- Large or private test decks (the IES deck and any future ones) stay **out of git** and live on the owner's external drive, at `/Volumes/Samsung USB/hermes/data/InterPoint/`. Internal disk space is limited, so do not copy them into the repo, a worktree or `corpus/`.
- Tests and `npm run bench` find them through an environment variable (for example `INTERPOINT_TEST_DATA`) that points at that folder. The small library sample decks stay in `corpus/`.
- When the variable is unset or the folder is missing (as in CI), tests that need external decks skip with a printed reason. Everything else still runs.
- Bulky generated test output (Playwright reports, traces, benchmark runs) stays git-ignored. Keep it small, or write it to the external drive when the variable is set.

## 7. Out of scope (for now)

- Phase 8 (hosting, accounts, sharing) and Phase 9 (PDF/PPTX export). Phase 3's standalone HTML export stays in scope.
- Writing edits back to `.pptx` (roadmap risk R1).
- Mobile browsers.
- Changes to the vendored library.
- Animations in the presenter view: it keeps showing a static current slide (owner decision, 2026-12-08).
- An "end of show" screen: running past the last slide stays on the last slide (owner decision, 2026-12-08).

## 8. Decisions (owner, 2026-12-08)

1. **Test data:** the IES deck stays out of git, on the external drive, along with other large test data (see §6, Test data).
2. **Presenter view:** keep the static current slide.
3. **End of show:** stay on the last slide.
4. **Docs location:** the roadmap and handoffs stay in `logs/`. New planning goes in `docs/PLAN.md` and links to `logs/ROADMAP.md`.

No open questions remain.
