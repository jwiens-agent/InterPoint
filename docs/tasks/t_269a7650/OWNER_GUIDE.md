# T9 owner guide: the worker can return media as separate Blobs

## What changed and why
The conversion code can now hand back slide HTML with short `ipmedia:<uuid>` placeholders instead of giant embedded images, plus a list of the media files (id, type, bytes). Later tasks (T10 onwards) use this to store media as Blobs and stop pushing ~100 MB of text through the browser. **Nothing in the app changes**: the app still asks for the old "inline" output, and a unit test proves that output is identical to before.

## Run it
```
cd /Users/jwiens/hermes-workspace/repos/InterPoint/.worktrees/t_269a7650
npm ci && npm test --silent
```
Look at: 13 test files, 124 passed, 1 skipped.

## Manual checks
1. `npx vitest run tests/unit/render.test.js` → 22 tests pass (the IES one skipped unless you set `INTERPOINT_TEST_DATA`).
2. `npm run build && npx playwright test --project=firefox --workers=2` → 55 passed, 5 skipped. Open the app (`npm run preview`), import `corpus/fixture-media.pptx`: it looks and behaves as before, and the GIF still animates.
3. `git diff origin/main -- tests/unit/gifFix.test.js` → only added lines.
No Chrome GIF check is needed (rule G): the browser receives exactly the same markup as before.

## Files worth reading, in order
1. `src/render.js` (new): `renderDeck(bytes, {media: 'inline'|'separate'})`.
2. `src/gifFix.js`: new opt-in `gifMediaIds` so GIF placeholders get the same rewrite.
3. `src/convert.worker.js`: calls `renderDeck`, transfers media bytes as ArrayBuffers.
4. `src/convertClient.js`: doc comment only.
5. `tests/unit/render.test.js`, `tests/unit/gifFix.test.js` (additions).

## For T11 (result shape of `'separate'`)
`{slides: string[], css, data, title, diagnostics, slideCount, media: [{id, mime, bytes}], mediaIds: string[][] (per slide: ids in its HTML or its player entry), cssMediaIds: string[]}`. `cssMediaIds` lists media referenced only by the shared CSS (none in the corpus); T11 must add them to the slides' `mediaIds`, or `saveImport` drops them. Through the worker, `media[i].bytes` is an `ArrayBuffer`.

## Known limits
- The library's own URL-encoded hatch-pattern SVG fills (`data:image/svg+xml,`; text.pptx has one) stay inline: they are generated, not media.
- If the library cannot convert an EMF/WMF/TIFF, the original bytes and MIME are kept.
- The worker's transfer code has no unit test (needs a real Worker); inline mode runs through it in the e2e specs, 'separate' is not exercised there until T10/T11.
