# T10 — Sandboxed media loader: owner guide

Kanban card: t_fa1f2203 · branch `feat/t10-media-loader`

## Owner check O1 (rule G: required before merge)

The CI Chrome guard cannot detect the GIF freeze (T5), so this PR needs your hands-on check, on your Mac with the drive mounted:

```
git fetch origin && git checkout feat/t10-media-loader
npm ci && npx playwright install firefox chromium
INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=chrome
```

It must pass (it uses your installed Google Chrome). Or by hand: `npm run dev`, open the IES deck in **Google Chrome** and in **Firefox**; slides 3, 4, 7 and 8 must animate in both. Then reply "O1 ok" on the PR (or say what you saw).

## What changed and why

Until now the deck was handed to the page as one HTML string with every picture, GIF and sound inlined as a base64 `data:` URI (about 100 MB for the IES deck), and every thumbnail and the presenter copied the slide's media again. Now the converter keeps media as separate Blobs (T9) and the page passes them to each frame as Blobs. The frame has no `allow-same-origin`, so it cannot use the page's Blob URLs. Instead each frame first loads a tiny fixed "loader" document (`src/frame.js`). The page posts it one `{html, media}` message; the loader creates its own object URLs, replaces the `ipmedia:<id>` placeholders and rewrites itself with the deck. Blobs are handles, so nothing is copied. Thumbnails and the presenter get a one-slide document with only that slide's media (plus media the shared stylesheet uses). Sandbox attributes, the bridge and per-deck token, and `?legacy` are unchanged.

## Try it

1. `npm run dev`, open http://localhost:5173, open `corpus/fixture-media.pptx`. Slide 2 GIF animates, slide 3 shows a picture, slide 4 plays audio. Thumbnails on the left show the same pictures.
2. Click **Presenter**: the popup shows the current slide with pictures and the GIF moving; use Next in either window and they stay together.
3. Open `http://localhost:5173/?legacy` and the same deck: looks the same (old data-URI path).
4. Optional: open the IES deck; it opens at once, 16 slides navigate, slides 3, 4, 7, 8 animate.
5. In the browser dev tools inspect the stage frame: `<img src>` values start with `blob:`, none with `data:image/`.

## Files worth reading, in order

1. `src/frame.js` — the loader, its message checks, and `mountDoc`.
2. `src/viewer.js` — `show(html, media)` uses the loader; no media = old Blob URL path (`?legacy`).
3. `src/main.js` — asks the worker for separate media, builds Blobs, gives each slide document its own media.
4. `src/slideDocs.js`, `src/thumbnails.js` — one-slide `{html, media}` documents; thumbnails mount through the loader.
5. `src/sync.js`, `src/presenter.js` — the presenter receives `doc: {html, media}`, validated (`sanitizeSlideDoc`).
6. `tests/unit/frame.test.js`, `tests/e2e/media.spec.js` — what proves it.

## AC4 numbers (Firefox, IES deck from the drive, single worker, my Mac run, three runs each)

|                    | converted             | usable (first slide up) | worst frame gap while displaying |
| ------------------ | --------------------- | ----------------------- | -------------------------------- |
| main, before       | 3004 / 2663 / 2646 ms | 4445 / 3606 / 3645 ms   | 279 / 317 / 183 ms               |
| this branch, after | 281 / 243 / 257 ms    | 373 / 325 / 340 ms      | 50 / 33 / 33 ms                  |

(The plan's 1067 ms figure came from another machine; on this one the baseline was 183–317 ms. Limit is < 3000 ms.) Measured with `node docs/tasks/t_fa1f2203/ac4-measure.mjs` against `npm run build && npm run preview -- --port 4173`. On the IES slides 3, 4, 7, 8 all 88 pictures in the stage were `blob:` and loaded. The existing "large deck" e2e also reports 50 ms (Firefox) and 67 ms (Chromium) displaying.

## Known limits

- Not run by me: Google Chrome (`--project=chrome`) — that is O1. WebKit not covered.
- I changed one assertion outside the listed files: `tests/e2e/fixture-media.tester.spec.js` expected the audio `src` to be `data:audio/wav…`; it is now `blob:…`.
- A frame whose document uses a placeholder with no media leaves it unresolved (it just fails to load), by design.
