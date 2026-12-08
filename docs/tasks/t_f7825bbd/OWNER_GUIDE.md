# T4 Synthetic fixture deck: owner guide

## Commands (start here)

```
npm run fixtures                 # regenerate corpus/fixture-media.pptx (same bytes every time)
npm run lint && npm test         # 60 unit tests, 10 of them new
npm run build
npx playwright test --project=firefox    # 48 passed, 3 skipped
npm run dev                      # then open corpus/fixture-media.pptx in Firefox
```

## What changed and why

CI had no deck with speaker notes, an animated GIF or audio, because the only such deck is the private 82 MB IES deck on your drive. So several tests were skipped in CI. This task adds a small made-up deck, `corpus/fixture-media.pptx` (22 KB), built by a script, `scripts/make-fixtures.mjs`, using the test builder that ships with the vendored library. The notes-panel and presenter-notes tests now run in CI on it, and the parity test now covers it (it skips the GIF slide and prints it).

The deck has 6 slides:
1. title, with notes
2. a stretched animated GIF (red/blue, 2 frames, 0.1 s each, loops), with notes
3. a PNG picture, no notes
4. an audio clip
5. a hidden slide
6. a picture whose image file is missing, which makes the library report a diagnostic (3 entries)

The GIF encoder is about 40 lines in the script, no new dependency. `logs/baseline.json` was regenerated with the IES deck folder set, so it keeps the IES row (16 slides, external) and adds the fixture row.

## Manual checks

1. `npm run fixtures`, then `git status`. Expect no change (deterministic).
2. `npm run dev`, open in Firefox, load `corpus/fixture-media.pptx`. Expect the counter `1 / 5` (the hidden slide is not counted).
3. Press Right once. Expect slide 2 with a rectangle flipping red and blue.
4. Press `S` on slides 1, 2, 3. Expect notes text on 1 and 2 and the empty placeholder on 3.
5. Go to slide 4. Expect a round blue audio icon; click it to play a short tone.
6. Keep pressing Right: slide 5 never appears; the last slide is the missing-image one (a mostly empty slide with a title).
7. `cat logs/baseline.json` has the IES row and the `fixture-media.pptx` row.

## Files to read, in order

1. `scripts/make-fixtures.mjs`: the generator and the small GIF encoder.
2. `tests/unit/fixtures.test.js`: what the deck must contain.
3. `package.json`: only the `fixtures` script added.
4. `logs/baseline.json`: new fixture row, IES row kept (millisecond values drift slightly between runs).
5. `corpus/fixture-media.pptx`: the generated deck (binary).

## Known limits

- The GIF is checked as markup and byte structure in unit tests, and animates in Firefox when opened by hand; no automated pixel test of the animation (that is T5).
- `gif.spec.js` (Chrome guard) is still skipped without Google Chrome; its deck selection is T5's.
- The manual checks above were not performed by hand by the developer (headless sandbox); they describe expected behaviour and the tester is asked to confirm them.
- I did not run the full e2e suite with the IES variable set (only the bench).
- The sandbox's /tmp was full, so browsers were installed under /opt, outside the repo.
