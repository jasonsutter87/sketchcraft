// A tool window's live preview: whatever is pressed, and however soon, the model ends up as asked with one undo step or none.
import { expect, it } from "vitest";
import { previewSteps } from "../src/modelpreview";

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
