# T8 test handoff (card t_b6706584, branch feat/t8-store)

## Setup
```
cd /Users/jwiens/hermes-workspace/repos/InterPoint/.worktrees/t_b6706584   # or your own checkout of feat/t8-store
npm ci
```

## Run the store tests / full suite
```
npx vitest run tests/unit/store          # expect: 1 file, 19 tests passed
npm test                                 # expect: 11 files, 89 tests passed (70 before T8 + 19 new)
npm run lint && npm run build            # expect: clean
npx playwright test --project=firefox --workers=2   # expect: 55 passed, 5 skipped (no e2e change)
npm audit --audit-level=high             # expect: exit 0, 0 vulnerabilities
npm ls idb fake-indexeddb                # expect: idb@8.0.4 (dependency), fake-indexeddb@6.2.9 (devDependency)
```

## Acceptance criteria
Tests live in `tests/unit/store.contract.js` (run through `tests/unit/store.idb.test.js`). Test names carry the AC number.

| AC | Test (name contains) | Expected |
| --- | --- | --- |
| 1 | `AC1: round trip…` | order, html, notes, player, css, media bytes and mime equal the input; `order survives reopening` |
| 2 | `AC2: ids are unique UUIDv4…`, `AC2: rename…` | all ids match UUIDv4 and are unique; rename: new title (trimmed), `rev` +1, `updatedAt` larger; survives `reopen()` |
| 3 | `AC3: delete removes…`, `AC3: no orphans after any sequence…` | shared media/css survive deleting one deck, gone after both; 40 random saves/deletes never leave an unreferenced media or stylesheet |
| 4 | `AC4: a failing transaction…` | a QuotaExceededError thrown at each of the 7 writes (css, 2 media, 3 slides, deck) leaves 0 decks, slides, media, stylesheets |
| 5 | `grep -rn "indexedDB\|from 'idb'" src` | matches only files under `src/store/` (the command prints nothing outside it) |

## Edge cases already covered (add yours in `tests/unit/store.tester.test.js`)
- empty deck (0 slides): saves, reads, deletes; no stylesheet stored
- rename of missing deck → `StoreError` code `NOT_FOUND`; empty title → `INVALID`
- delete of missing deck → `false`
- import media that no slide references is dropped (no orphans); slide referencing unknown media → `INVALID`, nothing written
- same file imported twice → two decks (owner Q5)
- `usage()`: per-deck bytes = media sizes + html length + css length; `estimate` is null when `navigator.storage` is absent (Node)

## Ideas not covered
Interleaved saves/deletes with media shared by *saveImport* (the store API itself only shares media when an import references an id already stored; the contract tests share via a raw second deck). Large blobs. Real Firefox IndexedDB (T11/T12 e2e).

## Notes for the tester
- Quota failures are injected with the `beforeWrite` option of `openStore` (test seam). `idb` uses the global `indexedDB`, so tests assign `globalThis.indexedDB = new IDBFactory()` per test.
- Importing in a browser is not wired up yet (T10/T11).
