# InterPoint

Web page that hosts slide decks. Open a `.pptx`, present it, and open the presenter window.

Project documents: [SPEC.md](SPEC.md) (what we build), [logs/ROADMAP.md](logs/ROADMAP.md) (phases), [docs/PLAN.md](docs/PLAN.md) (task plan), [docs/E2E_COVERAGE.md](docs/E2E_COVERAGE.md) (what the e2e tests cover). Latest status: [logs/PHASE2_HANDOFF.md](logs/PHASE2_HANDOFF.md).

## Supported browsers

- **Firefox**, latest stable desktop: primary. Every feature must work here.
- **Chrome** and **Edge**: secondary.
- **Safari**: best effort.

## Install

Needs Node 22.12 or newer (`engines` in `package.json`).

```sh
npm ci
npx playwright install firefox chromium
```

## Run

- `npm run dev`: dev server at http://localhost:5173 (open a `.pptx`; **Presenter** opens the presenter window)
- `npm run build`: production build (app + presenter page) into `dist/`
- `npm run preview`: serve the production build
- `npm run lint`: ESLint. `npm run format`: Prettier (rewrites files)
- `?legacy` on the app URL renders with the library's own page (the Phase 1 output), used as a test reference

## Running tests

Unit tests (Vitest):

```sh
npm test
```

End-to-end tests (Playwright). They build the app and serve it with `vite preview` on port 4173:

```sh
npm run e2e:firefox     # Firefox, the primary browser
npm run e2e:chromium    # Chromium
npm run e2e             # all projects (also needs Google Chrome, see below)
```

- **Small machines:** when `INTERPOINT_TEST_DATA` is NOT set, add `--workers=2`, for example `npm run e2e:firefox -- --workers=2`. The default number of Firefox workers timed out on a 3 GB machine. When the variable IS set, do not pass `--workers`: the config already uses one worker, and a `--workers` flag overrides it, so two Firefox workers each hold the 82 MB deck and the page crashes.
- **Chrome GIF guard:** `npx playwright test --project=chrome` runs one test in real Google Chrome (not Chromium), so Chrome must be installed. In CI it does **not** catch the GIF freeze, so a change that touches GIFs needs a manual check in Chrome (owner check O1, [docs/PLAN.md](docs/PLAN.md) section 9).
- **Dev server:** `E2E_DEV=1 npm run e2e:firefox` runs against `npm run dev` instead of the build. For debugging only: the dev server's module worker fails in Chromium after a reload.

## Test data

Large decks live outside the repository, on the owner's external drive. Point the tests at them:

```sh
export INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint"
```

- **Never copy these decks into the repository or `corpus/`.**
- With the variable set, Playwright uses one worker, so two browsers never hold the 82 MB deck at once.
- Without it, tests that need external decks skip. The reason is printed on the `[test-data]` line of the test output. The committed `corpus/` decks still run.

## Bench and fixtures

- `npm run bench`: conversion time and size baseline, written to `logs/baseline.json`. **Run it with `INTERPOINT_TEST_DATA` set.** Without it the run rewrites `logs/baseline.json` and drops the IES row; `git checkout logs/baseline.json` restores it.
- `npm run fixtures`: regenerates `corpus/fixture-media.pptx` deterministically.
- `corpus/` holds the committed test decks; `vendor/PPTX2HTML` is the pinned library (`vendor/VENDOR.md`).

## What CI runs

One `ci` job on ubuntu-latest (about 6 minutes) for every pull request to `main`: lint, unit tests, build, Firefox e2e, Chromium e2e, the Chrome GIF guard, then a stats line per project (unexpected and flaky counts). Pull requests that change only `*.md` or `docs/` skip CI. CI does not use `INTERPOINT_TEST_DATA`, so external-deck tests skip there.
