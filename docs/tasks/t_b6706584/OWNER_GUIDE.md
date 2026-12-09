# T8: Storage module behind a boundary — owner guide

**Run the store tests:**
```
cd /Users/jwiens/hermes-workspace/repos/InterPoint
git checkout feat/t8-store && npm ci
npx vitest run tests/unit/store     # 19 tests, all pass
npm test                            # 89 tests (11 files), all pass
```

## What changed and why
InterPoint now has a storage module in `src/store/` that can keep imported decks in the browser's IndexedDB: deck, slides, one stylesheet per import, and media as Blobs. Nothing uses it yet; the screens that save and reopen decks come in T10/T11. Only `src/store/` talks to IndexedDB (via the small `idb` library), so a server store could later replace it without touching the app. Importing the same file again always makes a new deck (your Q5), and the original .pptx is not kept (Q1).

## Manual checks
1. `npx vitest run tests/unit/store` → "19 passed".
2. `grep -rn "indexedDB\|from 'idb'" src` → only lines under `src/store/`.
3. `npm audit --audit-level=high` → "found 0 vulnerabilities".
4. `npm run build` and `npm run dev` → the app looks and behaves exactly as before (no UI change).

## Files worth reading, in order
1. `src/store/store.js` — the API (JSDoc) and `openStore()`.
2. `src/store/schema.js` — record shapes, validation, the `bytes` size rule.
3. `src/store/idb.js` — the IndexedDB backend; `deleteDeck` is the sweep that frees unused media and stylesheets in one transaction.
4. `src/store/ids.js` — UUIDv4 ids.
5. `tests/unit/store.contract.js` — behaviour tests any backend must pass.
6. `tests/unit/store.idb.test.js` — runs them on `fake-indexeddb`.

## Known limits
- Tested with a fake IndexedDB in Node only; real Firefox is covered by T11/T12.
- The import-result shape (`fileName, title?, stage, css, slides[], media[]`) is defined here in JSDoc; T9/T10 must produce it.
- Quota failure is simulated by a test hook, not by filling a real disk.
- Persistent-storage request (Q3) is UI work, not in this task.
