// What a tool's window needs to show its result before it is kept: the change is done (one undo step) and taken back before
// the next one, so Apply keeps what is on screen and Cancel leaves the model as it was. And the window's picture of it.
import { useEffect, useRef, useState } from "react";
import { holdRoom } from "./roomhold";
import type { Run } from "./panelkit";

/** How many windows with a preview are open: while there is one, Undo and Redo from the keyboard wait (see `previewOpen`). */
let open = 0;
/** A window that previews is open. Its step is the newest one on the undo stack and its take-back removes the newest step,
 *  so an Undo or Redo from a shortcut, with focus on a button of the window, would move the wrong step. */
export const previewOpen = () => open > 0;

/** A window's previews, takes-backs and last step, one after another, never overlapping. `shown` says a preview's step is
 *  on the undo stack. Only the newest waiting preview is kept: one that has not started when a newer one comes is dropped
 *  (the model is only ever put back for the last). `hold` (the room: guests' steps wait while a preview is on the stack)
 *  is taken with the first preview and let go of when the window has closed. */
export function previewSteps(run: Run, hold: () => () => void = () => () => {}, onLost: () => void = () => {}) {
  const shown = { current: false };
  let chain: Promise<unknown> = Promise.resolve();
  let closing = false;
  let working = 0;
  let waiting: { job: () => Promise<void>; done: (() => void)[] } | null = null;
  let release: (() => void) | null = null;
  // a take-back was refused: something else is on top of the preview (or the engine failed), so the preview stays in the model
  let lost = false;
  /** the model's revision just after the preview step was made: the take-back only undoes it while that is still the newest step */
  let rev: number | null = null;
  const queue = (job: () => Promise<unknown>) => (chain = chain.then(job, job));
  const counted = async (job: () => Promise<unknown>) => {
    working++;
    try {
      return await job();
    } finally {
      working--;
    }
  };
  const let_go = () => {
    release?.();
    release = null;
  };
  const steps = {
    shown,
    /** run a preview's own command: its answer says which revision the model is at with the preview in it */
    go: async (cmd: Record<string, unknown>, how?: { quiet?: boolean }) => {
      const r = await run(cmd, how);
      if (r.ok && typeof r.rev === "number") rev = r.rev;
      return r;
    },
    /** the preview stayed in the model (see `takeBack`): nothing more is previewed or applied, the window can only be closed */
    lost: () => lost,
    /** a preview is running now (not just waiting) */
    working: () => working > 0,
    /** queue a preview, in place of any other still waiting; none runs once the window is on its way out, or it would change the model behind a closed window */
    later: (job: () => Promise<void>): Promise<unknown> => {
      if (lost) return Promise.resolve();
      // a fresh hold for each preview: a window that is being used keeps the room held, one left idle lets go after its time
      release?.();
      release = hold();
      return new Promise<void>((done) => {
        if (waiting) {
          waiting.job = job;
          waiting.done.push(done);
          return;
        }
        const mine = (waiting = { job, done: [done] });
        void queue(() =>
          counted(async () => {
            if (waiting === mine) waiting = null;
            try {
              if (!closing && !lost) await mine.job();
            } finally {
              mine.done.forEach((d) => d());
            }
          })
        );
      });
    },
    /** queue the step that closes the window (apply or cancel); `false` from it means the window stays open after all */
    last: (job: () => Promise<boolean>) => {
      closing = true;
      return queue(() =>
        counted(async () => {
          closing = await job();
          if (closing) let_go();
        })
      );
    },
    /** the preview is taken back, but only while it is still the newest step: when something else landed since, nothing is
     *  undone (a person's own step must not go instead); the answer says whether the model is as before the preview */
    takeBack: async (): Promise<boolean> => {
      if (!shown.current) return true;
      shown.current = false;
      const r = await run(rev == null ? { cmd: "undo" } : { cmd: "undo", if_rev: rev }, { quiet: true });
      rev = null;
      if (r.ok === true) return true;
      // refused: no more previews, and Apply must not go on top of the one that stayed
      if (!lost) {
        lost = true;
        onLost();
      }
      return false;
    },
    /** the window is gone: let go of the room once what is queued has run */
    gone: () => {
      void chain.then(let_go, let_go);
    },
  };
  return steps;
}

/** `onLost`: the window says the preview stayed in the model (see `previewSteps`). */
export function usePreviewStep(run: Run, onLost: () => void = () => {}) {
  const now = useRef(run);
  now.current = run;
  const lostNow = useRef(onLost);
  lostNow.current = onLost;
  const steps = useState(() => previewSteps((cmd, how) => now.current(cmd, how), holdRoom, () => lostNow.current()))[0];
  useEffect(() => {
    open++;
    return () => {
      open--;
      steps.gone();
    };
  }, [steps]);
  return steps;
}

/** How long a changed model may take to reach the view before its picture is taken again. */
export const SETTLE_MS = 450;
/** A picture that took this long to make is not made again at once: the next waits this many times as long (a big model
 *  must not spend most of its time on the window's picture). */
const COST_FACTOR = 6;

/** A picture (data URL) for a window, taken as it opens and again once `changed` has stopped changing for a moment (a
 *  burst of changes, a preview that is taken back and made again, takes one picture, not one for each); null while there is none. */
export function usePicture(take: () => string | null, changed: unknown = null) {
  const [picture, setPicture] = useState<string | null>(null);
  const how = useRef(take);
  how.current = take;
  // how long the last picture took, and whether one has been taken yet
  const cost = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    const now = () => {
      const t0 = performance.now();
      const p = how.current();
      cost.current = performance.now() - t0;
      if (p) setPicture(p);
    };
    if (first.current) {
      first.current = false;
      // the model reaches the view a frame or two after the engine answered; a big one later
      let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(now)));
      const timer = window.setTimeout(now, SETTLE_MS);
      return () => (cancelAnimationFrame(frame), clearTimeout(timer));
    }
    const timer = window.setTimeout(now, Math.max(SETTLE_MS, cost.current * COST_FACTOR));
    return () => clearTimeout(timer);
  }, [changed]);
  return picture;
}
