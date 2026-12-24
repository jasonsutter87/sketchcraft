// Starting from the welcome screen: ask before an open model with work is replaced, and do the start as one undo step (S-06).
import { expect, it } from "vitest";
import { hasWork, inOneStep, mayReplace, REPLACE_HINT } from "../src/startfresh";

it("asks when the open model has work, and says it is kept", async () => {
  const asked: string[][] = [];
  const ok = await mayReplace(3, "Sunset block", async (...q) => (asked.push(q), true));
  expect(ok).toBe(true);
  expect(asked).toEqual([["Start the Sunset block?", REPLACE_HINT, "Start"]]);
  expect(REPLACE_HINT).toMatch(/Restore from backup/);
});

it("stops when the person says no", async () => {
  expect(await mayReplace(1, "new model", async () => false)).toBe(false);
});

it("asks nothing when the model is empty", async () => {
  let asked = 0;
  for (const faces of [0, undefined]) expect(await mayReplace(faces, "x", async () => (asked++, false))).toBe(true);
  expect(asked).toBe(0);
  expect(hasWork(0)).toBe(false);
  expect(hasWork(2)).toBe(true);
});

it("runs the whole start inside one batch, and closes it when it fails", async () => {
  const log: string[] = [];
  const exec = async (c: Record<string, unknown>) => (log.push(`${c.cmd}${c.id ? `#${c.id}` : ""}`), c.cmd === "begin_batch" ? { ok: true, batch: 7 } : { ok: true });
  await inOneStep(exec, async () => {
    log.push("new");
    log.push("line 1");
    log.push("line 2");
  });
  expect(log).toEqual(["begin_batch", "new", "line 1", "line 2", "end_batch#7"]);
  log.length = 0;
  await expect(inOneStep(exec, async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
  expect(log).toEqual(["begin_batch", "end_batch#7"]);
});
