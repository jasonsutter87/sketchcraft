// A tool window's live preview: whatever is pressed, and however soon, the model ends up as asked with one undo step or none.
import { expect, it } from "vitest";
import { previewOpen, previewSteps } from "../src/modelpreview";

const engine = () => {
  const done: string[] = [];
  const steps = previewSteps(async (cmd) => {
    await new Promise((r) => setTimeout(r, 2));
    if (cmd.cmd === "undo") done.pop();
    else done.push(String(cmd.cmd));
    return { ok: true };
  });
  const run = async (what: string) => {
    await new Promise((r) => setTimeout(r, 2));
    done.push(what);
  };
  const preview = (what: string) =>
    steps.later(async () => {
      await steps.takeBack();
      await run(what);
      steps.shown.current = true;
    });
  return { done, steps, run, preview };
};

it("takes each preview back before the next", async () => {
  const { done, preview } = engine();
  void preview("a");
  void preview("b");
  await preview("c");
  expect(done).toEqual(["c"]);
});

it("a preview that comes in while the window closes never runs", async () => {
  const { done, steps, run, preview } = engine();
  await preview("a");
  // Apply, then the preview of what was typed just before it
  void steps.last(async () => {
    await steps.takeBack();
    await run("applied");
    return true;
  });
  await preview("late");
  expect(done).toEqual(["applied"]);
});

it("closing leaves the model as it was, however soon after a change", async () => {
  const { done, steps, preview } = engine();
  void preview("a");
  void steps.last(async () => {
    await steps.takeBack();
    return true;
  });
  await preview("late");
  expect(done).toEqual([]);
});

it("previews go on when applying failed and the window stays", async () => {
  const { done, steps, preview } = engine();
  await steps.last(async () => false);
  await preview("a");
  expect(done).toEqual(["a"]);
});

// ---- a preview must never cost a real step (S-03), only the newest preview is kept (S-04) ----

/** an engine that keeps its undo stack and revision, as the real one does: `undo` with `if_rev` only works while the model is at that revision */
const stack = () => {
  const steps: string[] = [];
  let rev = 0;
  const calls: Record<string, unknown>[] = [];
  const run = async (cmd: Record<string, unknown>) => {
    calls.push(cmd);
    await new Promise((r) => setTimeout(r, 1));
    if (cmd.cmd === "undo") {
      if (cmd.if_rev !== undefined && cmd.if_rev !== rev) return { ok: false, stale: true, rev };
      steps.pop();
      return { ok: true, rev: ++rev };
    }
    steps.push(String(cmd.cmd));
    return { ok: true, rev: ++rev };
  };
  const another = async (what: string) => {
    steps.push(what);
    rev++;
  };
  return { steps, run, another, calls };
};

it("Cancel takes back the preview only: a step that landed after it is left alone", async () => {
  const e = stack();
  const s = previewSteps(e.run);
  await e.run({ cmd: "box" });
  await s.later(async () => {
    s.shown.current = (await s.go({ cmd: "bend" })).ok === true;
  });
  await e.another("guest's step"); // someone else's step between the preview and Cancel
  const back = await s.takeBack();
  expect(back).toBe(false);
  expect(e.steps).toEqual(["box", "bend", "guest's step"]);
});

it("Cancel takes back the preview when it is still the newest step", async () => {
  const e = stack();
  const s = previewSteps(e.run);
  await e.run({ cmd: "box" });
  await s.later(async () => {
    s.shown.current = (await s.go({ cmd: "bend" })).ok === true;
  });
  expect(await s.takeBack()).toBe(true);
  expect(e.steps).toEqual(["box"]);
  // and the second take-back does nothing
  expect(await s.takeBack()).toBe(true);
  expect(e.steps).toEqual(["box"]);
});

it("an Undo from a shortcut in between (the preview already gone) costs the person's step no more than before", async () => {
  const e = stack();
  const s = previewSteps(e.run);
  await e.run({ cmd: "box" });
  await s.later(async () => {
    s.shown.current = (await s.go({ cmd: "bend" })).ok === true;
  });
  await e.run({ cmd: "undo" }); // the key got through: the preview is gone
  // Cancel must not undo the box now
  expect(await s.takeBack()).toBe(false);
  expect(e.steps).toEqual(["box"]);
});

it("holds the room from the first preview until the window is closed, then lets go once", async () => {
  const events: string[] = [];
  const e = stack();
  const s = previewSteps(e.run, () => (events.push("hold"), () => events.push("release")));
  await s.later(async () => {});
  await s.later(async () => {});
  // a fresh hold for each preview (the old one let go): a window in use keeps the room held
  expect(events).toEqual(["hold", "release", "hold"]);
  await s.last(async () => true);
  expect(events).toEqual(["hold", "release", "hold", "release"]);
  s.gone();
  await new Promise((r) => setTimeout(r, 5));
  expect(events).toEqual(["hold", "release", "hold", "release"]);
});

it("keeps the room held when closing did not happen (Apply failed) and lets go when the window goes", async () => {
  const events: string[] = [];
  const s = previewSteps(stack().run, () => (events.push("hold"), () => events.push("release")));
  await s.later(async () => {});
  await s.last(async () => false);
  expect(events).toEqual(["hold"]);
  s.gone();
  await new Promise((r) => setTimeout(r, 5));
  expect(events).toEqual(["hold", "release"]);
});

it("keeps only the newest waiting preview: a pile of changes costs one preview after the one running", async () => {
  const ran: string[] = [];
  const s = previewSteps(async () => ({ ok: true }));
  let release!: () => void;
  void s.later(async () => {
    ran.push("running");
    await new Promise<void>((r) => (release = r));
  });
  await new Promise((r) => setTimeout(r, 2));
  let newest: Promise<unknown> = Promise.resolve();
  for (let i = 1; i <= 20; i++) newest = s.later(async () => void ran.push(`p${i}`));
  expect(s.working()).toBe(true);
  release();
  await newest;
  expect(ran).toEqual(["running", "p20"]);
});

it("Cancel does not wait behind a pile of previews: it runs right after the one that is running", async () => {
  const ran: string[] = [];
  const s = previewSteps(async () => ({ ok: true }));
  let release!: () => void;
  void s.later(async () => {
    ran.push("running");
    await new Promise<void>((r) => (release = r));
  });
  await new Promise((r) => setTimeout(r, 2));
  for (let i = 1; i <= 20; i++) void s.later(async () => void ran.push(`p${i}`));
  const closed = s.last(async () => (ran.push("closed"), true));
  release();
  await closed;
  expect(ran).toEqual(["running", "closed"]);
});

it("a window with a preview open stops the keyboard's Undo and Redo (previewOpen)", async () => {
  expect(previewOpen()).toBe(false);
});

it("once a take-back is refused the window is lost: no more previews, and it says so once", async () => {
  const e = stack();
  let said = 0;
  const s = previewSteps(e.run, () => () => {}, () => said++);
  await e.run({ cmd: "box" });
  await s.later(async () => {
    s.shown.current = (await s.go({ cmd: "bend" })).ok === true;
  });
  await e.another("guest's step");
  // the next change of a setting: take back, then run the tool again
  const ran: string[] = [];
  await s.later(async () => {
    await s.takeBack();
    if (s.lost()) return;
    ran.push("again");
  });
  expect(s.lost()).toBe(true);
  expect(said).toBe(1);
  await s.later(async () => void ran.push("never"));
  expect(ran).toEqual([]);
  expect(e.steps.filter((x) => x === "bend")).toHaveLength(1);
  await s.takeBack();
  expect(said).toBe(1);
});

it("a take-back the engine fails is not taken for success", async () => {
  let said = 0;
  const s = previewSteps(async (cmd) => (cmd.cmd === "undo" ? { ok: false, error: "boom" } : { ok: true, rev: 1 }), () => () => {}, () => said++);
  await s.later(async () => {
    s.shown.current = (await s.go({ cmd: "bend" })).ok === true;
  });
  expect(await s.takeBack()).toBe(false);
  expect(s.lost()).toBe(true);
  expect(said).toBe(1);
});

it("a preview that is taken back cleanly is never lost", async () => {
  const e = stack();
  const s = previewSteps(e.run);
  for (let i = 0; i < 3; i++) {
    await s.later(async () => {
      await s.takeBack();
      s.shown.current = (await s.go({ cmd: "bend" })).ok === true;
    });
  }
  expect(await s.takeBack()).toBe(true);
  expect(s.lost()).toBe(false);
  expect(e.steps).toEqual([]);
});
