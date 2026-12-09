# T8 test report (card t_b6706584, PR #11)

Developer head f226eca; tester adds `tests/unit/store.tester.test.js` (11 cases) and this report.

## Commands and results
| Command | Result |
| --- | --- |
| `npx vitest run tests/unit/store` | 2 files, 30 tests passed (19 developer + 11 tester) |
| `npm test` | 12 files, 100 tests passed |
| `npm run lint` | clean |
| `npm run build` | clean |
| `npm audit --audit-level=high` | exit 0 |
| `npm ls idb fake-indexeddb` | idb@8.0.4 (dependency), fake-indexeddb@6.2.9 (devDependency) |
| `grep -rn "indexedDB\|from 'idb'" src` (excluding src/store/) | no matches |
Playwright Firefox e2e was not re-run locally by me; CI runs it (see CI section).

## Acceptance criteria
- AC1 round trip: developer `AC1` tests read and passed.
- AC2 UUIDv4 ids, rename: developer `AC2` tests passed.
- AC3 delete/no orphans: developer `AC3` tests passed; plus my interleaved shared-media test.
- AC4 atomic save under quota failure: developer `AC4` test passed; plus my every-N-writes test with shared and new media.
- AC5 grep: clean (above).
All criteria covered; none uncovered.

## Tester cases (all pass)
Shared media: interleaved saves/deletes keep shared media until the last user is gone; failed second save leaves the first deck and its shared media untouched; single-owner delete sweeps all. Empty decks: 0-slide deck stores no css/media and can be listed, read, renamed, deleted; two empty imports give two decks. Rename: missing deck NOT_FOUND; deleted deck NOT_FOUND; whitespace title INVALID and unchanged; failed rename write leaves title and rev. Quota: failure at each write index leaves raw store identical to before; store usable afterwards; unknown media reference INVALID and writes nothing.

## Handoff notes
- Handoff followed without problems. The "Ideas not covered" item (sharing via saveImport) works: an import can reference already-stored media ids with no new bytes, and I covered it.
- Not covered: failure injection inside deleteDeck (the `beforeWrite` hook only fires on put, so delete atomicity cannot be fault-tested through the seam). Not blocking; deletes run in one transaction.
