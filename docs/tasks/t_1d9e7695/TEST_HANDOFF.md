# Test handoff: T7 README (card t_1d9e7695)

Branch `docs/t7-readme`. Only `README.md` and `docs/tasks/t_1d9e7695/` changed. Docs-only: no CI run expected.

## Setup
Fresh clone of the PR branch under the repos folder or your sandbox home (never /tmp):
```
git clone -b docs/t7-readme https://github.com/jwiens-agent/InterPoint.git ip-t7 && cd ip-t7
```
Then follow README.md literally.

## AC1: README works as written
1. `npm ci` then `npx playwright install firefox chromium`: both succeed (Node >= 22.12).
2. `npm test`: all unit tests pass.
3. `npm run e2e:firefox -- --workers=2` with the variable unset: runs; external-deck tests skip with reasons on the `[test-data]` line. Your sandbox excludes the two heavy IES tests: add `--grep-invert "large deck|speaker notes in the presenter"`.
4. Same with `export INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"` (if reachable): run `npm run e2e:firefox -- --grep-invert "large deck|speaker notes in the presenter"` WITHOUT `--workers` (the config uses one worker; passing `--workers=2` here makes the IES tests crash, which is why the README says not to). External tests run; expect 57 passed.
5. Check README claims: Firefox primary, Node >=22.12, Chrome guard command `npx playwright test --project=chrome` is the project in playwright.config.js, `E2E_DEV` exists there.
Expected: no step fails. Any step not working as written = failure.

## AC2: every command exists in package.json
Commands in README: `npm ci`, `npm test`, `npm run dev|build|preview|lint|format|e2e|e2e:firefox|e2e:chromium|bench|fixtures`, `npx playwright ...`. Check each `npm run` name against `scripts` in package.json (all 11 exist). Expect `grep -c "Playwright (Chromium" README.md` = 0.

## Edge cases
- `npm run bench` without the variable changes `logs/baseline.json`; `git checkout logs/baseline.json` restores it (do not commit it).
- Links in README resolve: SPEC.md, logs/ROADMAP.md, docs/PLAN.md, docs/E2E_COVERAGE.md, logs/PHASE2_HANDOFF.md.
- Full suite command: `npm test` (count as on main; no tests were changed).
