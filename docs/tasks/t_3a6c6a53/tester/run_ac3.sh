#!/bin/bash
# AC3 harness: 3 Firefox runs without drive, 3 with drive (minus the 2 big-deck tests)
export TMPDIR=$HOME/tmp; mkdir -p $TMPDIR
OUT=${OUT:-$HOME/tmp/ac3}; mkdir -p $OUT
for i in 1 2 3; do
  env -u INTERPOINT_TEST_DATA npx playwright test --project=firefox --workers=2 --reporter=line > $OUT/nodrive$i.txt 2>&1; echo "nodrive$i exit $?" >> $OUT/summary.txt
done
for i in 1 2 3; do
  INTERPOINT_TEST_DATA="/Volumes/Samsung USB/hermes/data/InterPoint" npx playwright test --project=firefox --workers=1 --grep-invert "large deck|speaker notes in the presenter" --reporter=line > $OUT/drive$i.txt 2>&1; echo "drive$i exit $?" >> $OUT/summary.txt
done
echo DONE >> $OUT/summary.txt
