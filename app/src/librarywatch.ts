// The Library panel's folder can change while the window is in the background: read it again on the way back.

/** Coming back to the window is a focus and a visibility event, a moment apart: they count as one. */
const TOGETHER_MS = 60;

/** Calls `reload` once when the window gets focus back or is shown again; returns how to stop. */
export function watchLibrary(win: EventTarget, doc: EventTarget & { hidden: boolean }, reload: () => void): () => void {
  let due: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    if (doc.hidden) return;
    clearTimeout(due);
    due = setTimeout(reload, TOGETHER_MS);
  };
  win.addEventListener("focus", check);
  doc.addEventListener("visibilitychange", check);
  return () => {
    clearTimeout(due);
    win.removeEventListener("focus", check);
    doc.removeEventListener("visibilitychange", check);
  };
}

/** `job`, run one at a time: asked for while it runs, it runs once more afterwards, so the last answer is the newest. */
export function oneAtATime(job: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  return () => {
    again = true;
    running ??= (async () => {
      try {
        while (again) {
          again = false;
          await job();
        }
      } finally {
        running = null;
      }
    })();
    return running;
  };
}
