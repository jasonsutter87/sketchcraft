// What a tool's window needs to show its result before it is kept: the change is done (one undo step) and taken back before
// the next one, so Apply keeps what is on screen and Cancel leaves the model as it was. And the window's picture of it.
import { useEffect, useRef, useState } from "react";
import type { Run } from "./panelkit";

/** A window's previews, takes-backs and last step, one after another, never overlapping. `shown` says a preview's step is
 *  on the undo stack. */
export function previewSteps(run: Run) {
  const shown = { current: false };
  let chain: Promise<unknown> = Promise.resolve();
  let closing = false;
  const queue = (job: () => Promise<unknown>) => (chain = chain.then(job, job));
  return {
    shown,
    /** queue a preview; none runs once the window is on its way out, or it would change the model behind a closed window */
    later: (job: () => Promise<void>) => queue(async () => (closing ? undefined : job())),
    /** queue the step that closes the window (apply or cancel); `false` from it means the window stays open after all */
    last: (job: () => Promise<boolean>) => {
      closing = true;
      return queue(async () => {
        closing = await job();
      });
    },
    takeBack: async () => {
      if (!shown.current) return;
      shown.current = false;
      await run({ cmd: "undo" }, { quiet: true });
    },
  };
}

export function usePreviewStep(run: Run) {
  const now = useRef(run);
  now.current = run;
  return useState(() => previewSteps((cmd, how) => now.current(cmd, how)))[0];
}

/** How long a changed model may take to reach the view before its picture is taken again. */
const SETTLE_MS = 450;

/** A picture (data URL) for a window, taken as it opens and again whenever `changed` does;
 *  null while there is none. */
export function usePicture(take: () => string | null, changed: unknown = null) {
  const [picture, setPicture] = useState<string | null>(null);
  const how = useRef(take);
  how.current = take;
  useEffect(() => {
    const now = () => setPicture((old) => how.current() ?? old);
    // the model reaches the view a frame or two after the engine answered; a big one later
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(now)));
    const timer = window.setTimeout(now, SETTLE_MS);
    return () => (cancelAnimationFrame(frame), clearTimeout(timer));
  }, [changed]);
  return picture;
}
