// The Cabinets download (#543) against the real engine: its plugin code runs here with the plugin API stood in (ctx.run
// goes to `sketchcraft serve`, the engine's line-by-line mode), so the boards, the cut list, the solids and an edit
// are the real thing. Needs a built engine: SKETCHCRAFT_BIN, or core's target/release or target/debug (skipped without).
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const targets = [process.env.CARGO_TARGET_DIR, path.join(root, "target")].filter(Boolean) as string[];
const bin = [process.env.SKETCHCRAFT_BIN, ...targets.flatMap((t) => [path.join(t, "release/sketchcraft"), path.join(t, "debug/sketchcraft")])].find((p) => p && fs.existsSync(p));

type Reply = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function startEngine() {
  const p: ChildProcessWithoutNullStreams = spawn(bin!, ["serve"], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting: ((r: Reply) => void)[] = [];
  readline.createInterface({ input: p.stdout }).on("line", (l: string) => waiting.shift()!(JSON.parse(l)));
  const run = (c: object) =>
    new Promise<Reply>((res) => {
      waiting.push(res);
      p.stdin.write(JSON.stringify(c) + "\n");
    });
  return { run, stop: () => p.kill() };
}

/** a plugin's main.js with a fake `sketchcraft`, and a context for each run: answers to its forms, and what is picked */
function loadPlugin(folder: string, engine: ReturnType<typeof startEngine>) {
  const commands: Record<string, (ctx: any) => Promise<void>> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  new Function("sketchcraft", fs.readFileSync(path.join(root, "core/plugins", folder, "main.js"), "utf8"))({ command: (id: string, fn: any) => (commands[id] = fn) }); // eslint-disable-line @typescript-eslint/no-explicit-any
  const toasts: string[] = [];
  const out: { selected?: { groups?: number[] }; shown?: { title: string; table?: { rows: (string | number)[][] } }; commands: number } = { commands: 0 };
  /** `answers`: one per form; a function gets the form (to check it) and returns the answers */
  const ctx = (answers: any[] = [], selection: Record<string, number[]> = {}) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    selection: { faces: [], edges: [], groups: [], instances: [], ...selection },
    units: "m",
    run: (c: object) => (out.commands++, engine.run(c)),
    ask: async (f: any) => { const a = answers.shift(); return typeof a === "function" ? a(f) : (a ?? null); }, // eslint-disable-line @typescript-eslint/no-explicit-any
    toast: (t: string) => toasts.push(t),
    show: (x: any) => (out.shown = x), // eslint-disable-line @typescript-eslint/no-explicit-any
    select: (s: any) => (out.selected = s), // eslint-disable-line @typescript-eslint/no-explicit-any
    progress: () => {},
  });
  return { commands, toasts, out, ctx };
}

const defaults = (f: { fields: { id: string; value: unknown }[] }) => Object.fromEntries(f.fields.map((x) => [x.id, x.value]));

describe.skipIf(!bin)("Cabinets", () => {
  let engine: ReturnType<typeof startEngine>;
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
    expect(cab.toasts.at(-1)).toMatch(/^Built 3 boxes \(Kitchen: base\), 2\.5 m long/);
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

  it("builds every room's sample in one go, with named parts the cut list reads (#588)", async () => {
    const want: Record<string, string[]> = {
      bath: ["Countertop", "Door", "False front", "Shelf"],
      garage: ["Workbench top", "Pegboard", "Drawer front", "Hanging rod"],
      bedroom: ["Top", "Drawer front", "Drawer side", "Drawer bottom"],
      closet: ["Hanging rod", "Divider", "Shelf", "Door"],
      builtins: ["Back panel", "Coat hook", "Divider", "Drawer front", "Shelf"],
    };
    for (const [room, names] of Object.entries(want)) {
      await engine.run({ cmd: "new" });
      const cab = loadPlugin("cabinets", engine);
      await cab.commands[`cabinet-sample-${room}`](cab.ctx());
      expect(cab.toasts.at(-1), room).not.toMatch(/Couldn't/);
      const parts: string[] = (await engine.run({ cmd: "parts" })).parts.map((p: { name: string }) => p.name);
      for (const n of names) expect(parts, `${room}: ${n}`).toContain(n);
    }
  });

  it("a kind's sizes and front come from its preset, and edit cabinet… reads the kind back (#588)", async () => {
    await engine.run({ cmd: "new" });
    const cab = loadPlugin("cabinets", engine);
    let second: { title: string; fields: { id: string; value: unknown }[] } | undefined;
    await cab.commands["cabinet-run"](
      cab.ctx([
        (f: any) => ({ ...defaults(f), kind: "Bedroom: dresser", widths: "800" }), // eslint-disable-line @typescript-eslint/no-explicit-any
        (f: any) => ((second = f), defaults(f)), // eslint-disable-line @typescript-eslint/no-explicit-any
      ]),
    );
    expect(second!.title).toMatch(/^Bedroom: dresser: 1 box/);
    expect(defaults(second!)).toMatchObject({ height: 0.8, depth: 0.5, drawers: 4, top: "Top in the front colour", color: "Natural oak" });
    expect(cab.toasts.at(-1)).toMatch(/^Built 1 box \(Bedroom: dresser\)/);
    const parts = (await engine.run({ cmd: "parts" })).parts.map((p: { name: string }) => p.name);
    expect(parts.filter((n: string) => n === "Drawer front")).toHaveLength(4);
    expect(parts).toContain("Top");
    const g = cab.out.selected!.groups!;
    const dresser = (await engine.run({ cmd: "info" })).groups.find((x: { id: number; name: string }) => g.includes(x.id) && x.name.startsWith("Dresser"));
    expect(dresser?.name).toBe("Dresser 800");
    let edit: { title: string } | undefined;
    await cab.commands["cabinet-edit"](cab.ctx([(f: any) => ((edit = f), null)], { groups: [dresser.id] })); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(edit!.title).toMatch(/^Edit dresser, 0\.8 m wide/);
  });

  it("says plainly when a rod or cubbies won't fit", async () => {
    await engine.run({ cmd: "new" });
    const cab = loadPlugin("cabinets", engine);
    const run = (first: object, second: object = {}) => cab.ctx([(f: any) => ({ ...defaults(f), ...first }), (f: any) => ({ ...defaults(f), ...second })]); // eslint-disable-line @typescript-eslint/no-explicit-any
    await cab.commands["cabinet-run"](run({ kind: "Closet: wardrobe", widths: "900" }, { height: 0.9 }));
    expect(cab.toasts.at(-1)).toMatch(/hanging rod needs a cabinet at least/);
    await cab.commands["cabinet-run"](run({ kind: "Closet: shoe cubbies", widths: "400" }, { cols: 6 }));
    expect(cab.toasts.at(-1)).toMatch(/6 cubby columns don't fit/);
  });
});
