// What a tool's window needs to show its result before it is kept: the change is done (one undo step) and taken back before
// the next one, so Apply keeps what is on screen and Cancel leaves the model as it was. And the window's picture of it.
import { useEffect, useRef, useState } from "react";
import type { Run } from "./panelkit";

/** Previews and takes-backs run one after another, never overlapping. `shown` says a preview's step is on the undo stack. */
export function usePreviewStep(run: Run) {
  const shown = useRef(false);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const later = (job: () => Promise<void>) => (chain.current = chain.current.then(job, job));
  const takeBack = async () => {
    if (!shown.current) return;
    shown.current = false;
    await run({ cmd: "undo" }, { quiet: true });
  };
  return { shown, later, takeBack };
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
