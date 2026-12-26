// A change made by another program (an assistant over MCP) counts as a change of the model: the live link goes by it.
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

it("moves when another program changed the model, and only then", async () => {
  vi.stubGlobal("window", { location: { search: "" } });
  const { modelChange, modelRevision, sync } = await import("../src/engine");
  let changed = false;
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(changed), { headers: { "Content-Type": "application/json" } }));
  const [change, own] = [modelChange(), modelRevision()];
  expect(await sync()).toBe(false);
  expect(modelChange()).toBe(change);
  changed = true;
  expect(await sync()).toBe(true);
  expect(modelChange()).not.toBe(change);
  // not this page's own change: the autosave leaves it, it is in the file already
  expect(modelRevision()).toBe(own);
});
