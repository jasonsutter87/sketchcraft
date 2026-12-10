import { describe, expect, it } from "vitest";
import { splitLocked } from "../src/viewport/lockedsel";
import { EMPTY } from "../src/selection";

const scene = {
  groups: [{ id: 1, tag: "Walls" }, { id: 2, tag: "Floors" }, { id: 3, tag: null }],
  instances: [{ id: 10, tag: "Walls" }, { id: 11, tag: null }],
  lockedTags: ["Walls"],
} as never;

describe("a selection on a locked tag (#558)", () => {
  it("splits what is on the locked tag from the rest", () => {
    const sel = { ...EMPTY, groups: [1, 2, 3], instances: [10, 11], faces: [5] };
    const { free, locked } = splitLocked(sel, scene);
    expect(locked.groups).toEqual([1]);
    expect(locked.instances).toEqual([10]);
    expect(free.groups).toEqual([2, 3]);
    expect(free.instances).toEqual([11]);
    expect(free.faces).toEqual([5]);
    expect(locked.faces).toEqual([]);
  });
  it("leaves the selection alone when no tag is locked", () => {
    const sel = { ...EMPTY, groups: [1] };
    expect(splitLocked(sel, { groups: [], instances: [] } as never).free).toBe(sel);
  });
});
