# T1 — CI workflow: tester handoff

## Setup (exactly as typed)

```
git fetch origin && git checkout feat/t1-ci
npm ci
npx playwright install firefox chromium      # into your sandbox cache, never the repo
```

Do not set `INTERPOINT_TEST_DATA` and do not put the IES deck in `corpus/`.

## Test cases

| # | What | Input | Expected | Covers |
|---|------|-------|----------|--------|
| 1 | Workflow matches PLAN §3.2 | read `.github/workflows/ci.yml` | `on`: `pull_request` branches `[main]` + `workflow_dispatch`, no push/schedule; `paths-ignore: ['**/*.md','docs/**']`; concurrency group `ci-${{ github.event.pull_request.number \|\| github.ref }}`, cancel-in-progress true; `permissions: contents: read`; one job `ci`, runner `ubuntu-24.04` (DEVIATION from PLAN `ubuntu-latest`: latest is now Ubuntu 26.04, which Playwright 1.55.1 refuses; see PR body), `timeout-minutes: 10`, no matrix; steps in order: checkout, setup-node (24, `cache: npm`), `npm ci`, Playwright cache on `~/.cache/ms-playwright` keyed on OS + version, install `--with-deps` on miss / `install-deps` on hit, lint, test, build, Firefox e2e, Chromium e2e with `if: ${{ !cancelled() }}`, upload `playwright-report/` on failure, `retention-days: 7` | AC1 |
| 2 | CI run at exact head | `gh api "repos/jwiens-agent/InterPoint/actions/runs?head_sha=<sha>"` then `.../runs/<id>/jobs` and the log | job `ci` completed/success; log shows lint clean, `Tests  50 passed (50)`, build OK, Firefox e2e `44 passed` + `3 skipped`, Chromium e2e the same | AC2, AC3, AC4 |
| 3 | Cache hit | second run of the same head (re-run) | "Cache Playwright browsers" restored; `Install browsers (cache miss)` skipped; `install-deps` step ran | AC2 |
| 4 | PR body | `gh pr view --json body` | job duration, Firefox/Chromium versions, counts per browser, quarantine list (none), forged-message mutation check, cache-hit run | AC4 |
| 5 | Local Firefox e2e | `npm run lint && npm test && npm run build && npm run e2e:firefox` | lint clean; `50 passed`; build OK; e2e serves on 4173, ends `44 passed`, `3 skipped` (notes panel, presenter notes, GIF: IES deck absent) | AC5 |
| 6 | Local Chromium e2e | `npm run e2e:chromium` | `44 passed`, `3 skipped` (arm64 container; CI x64 is the authority) | AC2 |
| 7 | Forged-message test still guards | remove ` && d.token === token` in `src/viewer.js`; `npm run build && npx playwright test --project=firefox -g "wrong token"`; then `git checkout src/viewer.js` | test FAILS (counter `Slide 6 of 99`); passes again after restoring. Never commit | PLAN T1 build |
| 8 | Dev-server switch | `E2E_DEV=1 npx playwright test --project=firefox -g "keyboard navigation"` | runs on port 5173 and passes | config |
| 9 | Quarantine | `grep -rn "test.fixme" tests/e2e` | no matches | AC3 / rule H |
| 10 | Scope | `git diff --stat origin/main...HEAD` | only `.github/workflows/ci.yml`, `playwright.config.js`, `package.json` (3 script lines), `tests/e2e/viewer.spec.js`, `docs/tasks/t_d4a58666/*`; `package-lock.json` unchanged | rule A |

## Edge cases / failure paths

- A docs-only change must not start CI (`paths-ignore`).
- Locally `reuseExistingServer` is on; in CI (`CI=1`) it is off.

## Full suite

`npm run lint && npm test && npm run build && npm run e2e:firefox && npm run e2e:chromium`
Expected: unit 50 passed (7 files); Firefox 44 passed / 3 skipped / 0 failed; Chromium 44 passed / 3 skipped / 0 failed.
