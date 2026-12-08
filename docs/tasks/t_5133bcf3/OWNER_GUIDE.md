# T2 Dependency updates: owner guide

## Reinstall and run the checks
```
cd /Users/jwiens/hermes-workspace/repos/InterPoint   # then: git checkout feat/t2-deps
npm ci
npm run lint && npm test && npm run build && npm audit --audit-level=high
npm ls vite vitest @playwright/test
npx playwright install firefox chromium && npm run e2e:firefox   # optional, about 2 minutes
```
Expected: lint clean, 50 unit tests pass, build OK, audit "found 0 vulnerabilities", versions vite 7.3.8, vitest 5.1.2, Playwright 1.65.2, Firefox e2e 44 passed / 3 skipped.

## What changed and why
The security advisories (vite, vitest, cross-spawn via eslint) are fixed by upgrading dev tools: vite 7.1.7 → 7.3.8, vitest 3.2 → 5.1.2, @playwright/test 1.55.1 → 1.65.2 (CI now tests Firefox 159.0 and Chromium 159.0.8154.6). `package.json` also gets `engines.node >=22.12`. No app source or tests changed; vitest 5 needed no config change.

CI: `runs-on` is back to `ubuntu-latest` (Ubuntu 26.04). Playwright 1.65.2 works there, so the T1 workaround is gone. I also had to change one other line in `ci.yml`: the "Browser versions" step's `grep` expected the old `playwright install --dry-run` output and failed on 1.65; it now matches the new format. This is outside the "runs-on only" ruling, but CI could not pass without it. Please confirm.

## Manual checks
1. Open PR #5 and check the `ci` job is green on the latest commit. The log shows `Image: ubuntu-26.04`, Playwright 1.65.2, both browser versions, 50 unit tests, 44 passed / 3 skipped in each browser.
2. Run the commands above on the Mac: results as listed.

## Files worth reading
1. `package.json`: new versions and `engines`.
2. `.github/workflows/ci.yml`: the `runs-on` line and the `grep` in "Browser versions".
3. `package-lock.json`: generated; skim only.

## Known limits
My sandbox runs Node 26; CI uses Node 24; `engines` allows both. Not tested: local e2e on macOS (my sandbox is Linux arm64). npm warns that esbuild's postinstall script is not approved; the build works regardless.
