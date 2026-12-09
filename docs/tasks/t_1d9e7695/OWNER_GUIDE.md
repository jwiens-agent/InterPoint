# Owner guide: T7 README

## What changed
The README now says which browsers are supported (Firefox primary, Chrome/Edge secondary, Safari best effort), how to install, how to run unit and e2e tests, how to use the external test data, what bench and fixtures do, and what CI runs. The old "Playwright (Chromium...)" line is gone. Docs only; no code or package.json change.

## Check it
1. Open README.md; read top to bottom.
2. On the Mac: `npm ci`, `npm test` (expect pass), `npm run e2e:firefox` (expect pass).
3. `export INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"` then `npm run e2e:firefox`: one worker, external deck tests run.
4. Confirm every `npm run` name exists in package.json.

## Files to read
1. `README.md`: the whole change.
2. `docs/tasks/t_1d9e7695/TEST_HANDOFF.md`: tester steps.

## Limits
Not run by me: full e2e (the README was checked against package.json, playwright.config.js and ci.yml only). The tester walks it through. The GIF freeze is not caught by CI; GIF changes still need your manual Chrome check (O1). No CI run for this PR (docs-only).
