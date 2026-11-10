// Presentation timer with an injectable clock (so it is testable without waiting).
export function createTimer(now = () => performance.now()) {
  let acc = 0; // ms accumulated while paused
  let since = null; // clock reading when it last started running, null while paused
  return {
    start() {
      if (since === null) since = now();
    },
    pause() {
      if (since !== null) {
        acc += now() - since;
        since = null;
      }
    },
    /** Back to 0:00. Keeps running if it was running. */
    reset() {
      acc = 0;
      if (since !== null) since = now();
    },
    elapsed() {
      return acc + (since === null ? 0 : now() - since);
    },
    get running() {
      return since !== null;
    },
  };
}

/** 65_000 -> "01:05"; 3_725_000 -> "1:02:05". */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  const two = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}
