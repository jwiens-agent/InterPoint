# T1 — CI workflow: owner guide

## Run the checks locally

```
npm ci
npx playwright install firefox chromium      # once; browsers go to Playwright's own cache, not the repo
npm run lint
npm test                                     # unit: 50 passed
npm run build
npm run e2e:firefox                          # builds, serves the production build on :4173, runs Firefox
npm run e2e:chromium                         # same, Chromium
E2E_DEV=1 npm run e2e:firefox                # debugging only: uses the dev server on :5173
```

Expected on a clean checkout without the private IES deck: Firefox **44 passed, 3 skipped, 0 failed**; Chromium **44 passed, 3 skipped, 0 failed**. Quarantined tests: **0**. The 3 skips are the tests that need the private IES deck (notes panel, presenter notes, GIF animation); they skip by themselves when the deck is not in `corpus/`.

## What changed and why

InterPoint had no CI. This adds one GitHub Actions job, `ci`, that runs on every pull request to `main` (and by hand via `workflow_dispatch`): lint, unit tests, production build, then the Playwright e2e suite in Firefox (the primary browser) and then Chromium. e2e now runs against the production build (`vite preview`, port 4173) instead of the dev server, because the dev server's module worker fails in Chromium after a reload. Docs-only changes do not start CI.

One test was wrong rather than the app: "state messages from another deck" built a message event with a cross-origin `source`, which Firefox refuses. It now sends the forged message from inside the viewer frame. I checked once, without committing, that it still fails when the token check in `src/viewer.js` is removed (counter shows "Slide 6 of 99").

## Manual checks

1. Open `.github/workflows/ci.yml`: one job `ci`, `ubuntu-24.04` (not `ubuntu-latest`: latest is now Ubuntu 26.04 and Playwright 1.55.1 does not support it; revisit after T2), `timeout-minutes: 10`, triggers `pull_request` (main) and `workflow_dispatch`, `paths-ignore` for `*.md` and `docs/**`, `concurrency` that cancels older runs, `permissions: contents: read`.
2. On the PR's Actions run: the job `ci` is green; the steps lint, unit, build, `e2e Firefox`, `e2e Chromium` are all listed. The "Browser versions" step prints the browser versions.
3. Re-run the job: the step "Cache Playwright browsers" says "Cache restored" and "Install browsers (cache miss)" is skipped.
4. Locally, `npm run e2e:firefox` ends with `44 passed` and `3 skipped`.

## Files worth reading, in order

1. `.github/workflows/ci.yml` — the whole workflow.
2. `playwright.config.js` — projects, production-build web server, CI settings, reporters.
3. `package.json` — new scripts `preview`, `e2e:firefox`, `e2e:chromium`.
4. `tests/e2e/viewer.spec.js` — the rewritten forged-message test.

## Known limits

- The pass counts above were measured in an arm64 Linux container; the CI run (x64) is the authority and its numbers are in the PR body.
- The 3 skipped tests that need the private IES deck are not run anywhere yet (T3 adds the test-data variable, T4 a synthetic deck).
- No required status check is set on `main`; the coordinator checks for a green `ci` job at the PR's exact head.
- The Chrome GIF guard and the `chrome` project come with T5.
