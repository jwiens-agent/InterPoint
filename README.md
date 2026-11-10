# InterPoint
Web page that hosts slide decks (see `logs/ROADMAP.md`; latest status in `logs/PHASE2_HANDOFF.md`).

- `npm install` – once, after cloning
- `npm run dev` – dev server at http://localhost:5173 (open a `.pptx`; **Presenter** opens the presenter window)
- `npm run build` – production build (app + presenter page) into `dist/`
- `npm test` – Vitest unit tests
- `npm run e2e` – Playwright (Chromium; run `npx playwright install chromium` once)
- `npm run bench` – conversion time/size baseline -> `logs/baseline.json`
- `corpus/` – test decks; `vendor/PPTX2HTML` – pinned library (`vendor/VENDOR.md`)
- `?legacy` on the app URL renders with the library's own page (the Phase 1 output), used as a test reference
