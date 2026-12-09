// Removes the private deckInfo cache directory the config created for this run.
import { rmSync } from 'node:fs';

export default function globalTeardown() {
  const dir = process.env.INTERPOINT_DECKINFO_DIR;
  if (dir) rmSync(dir, { recursive: true, force: true });
}
