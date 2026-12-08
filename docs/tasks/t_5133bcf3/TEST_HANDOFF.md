# T2 Dependency updates: test handoff

Branch `feat/t2-deps`, PR #5 (draft). Changes: `package.json`, `package-lock.json`, `.github/workflows/ci.yml` (see "CI edits"), docs. No source or test changes.

## Setup (fresh copy, not /tmp)
```
cd <repos folder> && git clone https://github.com/jwiens-agent/InterPoint.git ip-t2-test && cd ip-t2-test
git checkout feat/t2-deps
npm ci
```

## Test cases
1. **Audit** (AC1): `npm audit --audit-level=high` → prints `found 0 vulnerabilities`, exit 0.
2. **Versions** (AC2): `npm ls vite vitest @playwright/test` → `vite@7.3.8`, `vitest@5.1.2`, `@playwright/test@1.65.2` (vite deduped under vitest). No fallback to vitest 3 was needed.
3. **Unit / lint / build** (AC3): `npm test` → 7 files, **50 passed**. `npm run lint` → no output, exit 0. `npm run build` → `✓ built`, vite v7.3.8.
4. **engines**: `npm pkg get engines.node` → `">=22.12"`.
5. **Diff scope**: `git diff --stat origin/main...HEAD` lists only `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `docs/tasks/t_5133bcf3/*`.
6. **CI log** (AC3, AC4). Run 48158035102 (head before the docs commit) showed: runner `Image: ubuntu-26.04`; `Version 1.65.2`; `Firefox 159.0 (playwright firefox v1572)`; `Chrome for Testing 159.0.8154.6 (playwright chromium v1255)`; `Chrome Headless Shell 159.0.8154.6`; unit 50 passed; e2e Firefox `44 passed, 3 skipped`; e2e Chromium `44 passed, 3 skipped`. Verify the same on the exact final head (the PR body names the sha and run id): `gh api "repos/jwiens-agent/InterPoint/actions/runs?head_sha=<sha>"` and `.../runs/<id>/jobs`; `gh pr view 5 --json headRefOid` must equal the sha.
7. **Optional local e2e** (needs Playwright browsers): `CI=1 npm run e2e:firefox` → 44 passed, 3 skipped (IES deck absent).

## CI edits
- `runs-on: ubuntu-latest` (26.04). Playwright 1.65.2 installs and runs there; the T1 `ubuntu-24.04` workaround and its comment are removed.
- The "Browser versions" step's `grep` was updated for the new `playwright install --dry-run` output (`Firefox 159.0 (...)`, `Chrome for Testing ...`). The old pattern exited 1 and failed the job (run 48157208983). This is beyond the "runs-on only" ruling; flagged in the PR.

## Edge cases
- The 3 skips are the IES-deck tests (no `INTERPOINT_TEST_DATA`): expected.
- Cache key is now `playwright-Linux-1.65.2` (cache miss on the first run).
- `npm install` warns about esbuild's postinstall (`install-scripts`); harmless, build works.

## Full suite
`npm test` → 50 passed. e2e: Firefox 44 passed + 3 skipped, Chromium 44 passed + 3 skipped.
