// The Cabinets download (#543) against the real engine: its plugin code runs here with the plugin API stood in (ctx.run
// goes to `sketchcraft serve`, the engine's line-by-line mode), so the boards, the cut list, the solids and an edit
// are the real thing. Needs a built engine (see pluginharness.ts; skipped without).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine } from "./pluginharness";

describe.skipIf(!bin)("Cabinets", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  it("builds the sample kitchen, and its cut list is the boards counted by hand", async () => {
    await engine.run({ cmd: "new" });
    const cab = loadPlugin("cabinets", engine);
    const t0 = Date.now();
    await cab.commands["cabinet-sample"](cab.ctx());
    const ms = Date.now() - t0;
    expect(cab.toasts[0]).toMatch(/^A 3 m kitchen run/);
    // well under the plugin's time limit (10 s in a command; 1 minute in a run)
    expect(ms).toBeLessThan(5000);

    // counted by hand, a cabinet at a time (frameless, 18 mm carcass):
    //   base door 600: 2 sides, bottom, 2 top stretchers, back, toe kick, 1 shelf, 1 door = 9
    //   sink base 900: 2 sides, bottom, 2 stretchers, back, toe kick, 2 doors, false front = 10 (no shelf)
    //   drawers 600, 3 drawers: 2 sides, bottom, 2 stretchers, back, toe kick = 7, and 5 boards a drawer
    //     (front, 2 sides, back, bottom) = 15 -> 22
    //   base door 900: the 9 of the first, with a second door = 10
    //   countertop 1, right end panel 1
    const base = 9 + 10 + (7 + 3 * 5) + 10 + 1 + 1;
    //   wall door 600: 2 sides, bottom, top, back, 1 shelf, 1 door = 7
    //   wall door2 900: the same with 2 doors = 8
    //   wall open 600: 2 sides, bottom, top, back, 3 shelves = 8
    //   wall door 900: 2 doors, 1 shelf = 8
    const wall = 7 + 8 + 8 + 8;
    expect(base).toBe(53);
    expect(wall).toBe(31);

    const parts = (await engine.run({ cmd: "parts" })).parts as { id: number; name: string; size: number[] }[];
    expect(parts).toHaveLength(base + wall);
    const count = (n: string) => parts.filter((p) => p.name === n).length;
    expect(count("Side")).toBe(2 * 8);
    expect(count("Door")).toBe(1 + 2 + 0 + 2 + (1 + 2 + 0 + 2));
    expect(count("Drawer front")).toBe(3);
    expect(count("False front")).toBe(1);
    expect(count("Toe kick")).toBe(4);
    expect(count("Countertop")).toBe(1);
    expect(count("End panel")).toBe(1);
    expect(count("Shelf")).toBe(1 + 0 + 0 + 1 + (1 + 1 + 3 + 1));

    // the built-in Cut list reads them: its quantities add up to the same count, one line a size and material
    const cut = loadPlugin("cutlist", engine);
    await cut.commands["cut-list"](cut.ctx());
    expect(cut.out.shown!.title).toBe(`Cut list: ${base + wall} parts`);
    const rows = cut.out.shown!.table!.rows;
    expect(rows.reduce((n, r) => n + Number(r[1]), 0)).toBe(base + wall);
    // the countertop is 3.043 m: the run, a 25 mm overhang at the left, and the end panel's 18 mm at the right
    expect(rows.find((r) => r[0] === "Countertop")![2]).toBe("3043 mm");
    expect(rows.every((r) => r[7])).toBe(true); // every part has a material

    // every board is a solid
    for (const p of parts) {
      const c = await engine.run({ cmd: "check_solid", ids: [p.id] });
      expect(c.solid, `${p.name} ${p.id}`).toBe(true);
    }
    // and none overlaps another
    const check = await engine.run({ cmd: "check" });
    expect(check.overlaps.count).toBe(0);
  });

  it("rebuilds an edited cabinet in place, with its settings kept", async () => {
    await engine.run({ cmd: "new" });
    const cab = loadPlugin("cabinets", engine);
    await cab.commands["cabinet-sample"](cab.ctx());
    const [first] = cab.out.selected!.groups!;
    const before = (await engine.run({ cmd: "parts" })).parts.length;
    const edit = cab.ctx(
      [(f: { fields: { id: string; value: unknown }[] }) => ({ ...defaults(f), width: 0.5, shelves: 2, doors: "Two" })],
      { groups: [first] },
    );
    await cab.commands["cabinet-edit"](edit);
    expect(cab.toasts.at(-1)).toBe("Rebuilt the base cabinet.");
    // narrower, a shelf more and a second door: two boards more than before
    expect((await engine.run({ cmd: "parts" })).parts.length).toBe(before + 2);
    const [fresh] = cab.out.selected!.groups!;
    expect(fresh).not.toBe(first);
    const info = await engine.run({ cmd: "info" });
    const carrier = info.instances.find((i: { name: string }) => i.name === `Cabinet settings ${fresh}`);
    const attrs = (await engine.run({ cmd: "set_attrs", id: carrier.id, attrs: {} })).attrs;
    expect(attrs).toMatchObject({ cab_kind: "base", cab_w: "0.5", cab_shelves: "2", cab_front: "door2", cab_x: "0", cab_z: "0" });
    // a plain board isn't a cabinet
    const board = (await engine.run({ cmd: "parts" })).parts[0].id;
    const again = cab.ctx([], { groups: [board] });
    await cab.commands["cabinet-edit"](again);
    expect(cab.toasts.at(-1)).toMatch(/isn't a cabinet this plugin built/);
  });

  it("splits a run evenly, caps the boxes and explains bad numbers in plain English", async () => {
    await engine.run({ cmd: "new" });
    const cab = loadPlugin("cabinets", engine);
    const run = (first: object, second: object = {}) => cab.ctx([(f: any) => ({ ...defaults(f), ...first }), (f: any) => ({ ...defaults(f), counter: false, ...second })]); // eslint-disable-line @typescript-eslint/no-explicit-any
    // 2.5 m with boxes no wider than 0.9 m: three boxes of 833 mm
    await cab.commands["cabinet-run"](run({ length: 2.5, max: 0.9 }));
    expect(cab.toasts.at(-1)).toMatch(/^Built 3 boxes, 2\.5 m of base cabinets/);
    expect((await engine.run({ cmd: "parts" })).parts.filter((p: { name: string }) => p.name === "Back")).toHaveLength(3);
    await cab.commands["cabinet-run"](run({ length: 30, max: 0.15 }));
    expect(cab.toasts.at(-1)).toMatch(/the most in one run is 24/);
    await cab.commands["cabinet-run"](run({ widths: "600, abc" }));
    expect(cab.toasts.at(-1)).toMatch(/couldn't read the box widths/);
    await cab.commands["cabinet-run"](run({ widths: "600, 900", list: "door" }));
    expect(cab.toasts.at(-1)).toMatch(/listed 1 fronts but the run has 2 boxes/);
    await cab.commands["cabinet-run"](run({ widths: "600", list: "bogus" }));
    expect(cab.toasts.at(-1)).toMatch(/"bogus" isn't a front I know/);
    await cab.commands["cabinet-run"](run({ widths: "600" }, { height: 0.2 }));
    expect(cab.toasts.at(-1)).toMatch(/isn't tall enough for its toe kick/);
  });
});
