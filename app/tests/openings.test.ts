// The Openings download (#589) against the real engine (see pluginharness.ts; skipped without one): openings punched
// by count and spacing, rough openings, and framing counted by hand.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

const T = 0.0381; // the plugin's lumber thickness
const count = (names: string[], n: string) => names.filter((x) => x === n).length;

describe.skipIf(!bin)("Openings", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** a fresh model with one straight wall, `length` long */
  const wall = async (length = 4, height = 2.6) => {
    await engine.run({ cmd: "new" });
    return (await engine.run({ cmd: "wall", points: [[0, 0, 0], [length, 0, 0]], thickness: 0.2, height, closed: false })).group as number;
  };
  const holes = async (group: number) => {
    const fs = (await engine.run({ cmd: "faces", group, outlines: true })).faces as Reply[];
    return fs.filter((f) => f.normal[1] < -0.99).flatMap((f) => f.inner as number[][][]);
  };
  const parts = async () => ((await engine.run({ cmd: "parts" })).parts as { name: string }[]).map((p) => p.name);

  it("spreads three windows evenly along a wall, at the sill and head asked for", async () => {
    const g = await wall(4);
    const op = loadPlugin("openings", engine);
    await op.commands["openings-punch"](op.ctx([(f: any) => defaults(f), (f: any) => defaults(f)], { groups: [g] })); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(op.toasts.at(-1)).toBe("Punched 3 of 3 windows.");
    const check = await engine.run({ cmd: "check" });
    expect(check.counts.windows).toBe(3);
    // 4 m less three 0.9 m windows is 1.3 m: four gaps of 0.325 m
    const hs = (await holes(g)).map((h) => [Math.min(...h.map((p) => p[0])), Math.min(...h.map((p) => p[2])), Math.max(...h.map((p) => p[2]))]).sort((a, b) => a[0] - b[0]);
    expect(hs).toHaveLength(3);
    hs.forEach(([x, lo, hi], i) => {
      expect(x).toBeCloseTo(0.325 + i * 1.225, 3);
      expect(lo).toBeCloseTo(0.9, 3);
      expect(hi).toBeCloseTo(2.1, 3);
    });
  });

  it("centres a grid of rough openings at a gap: holes with no components, then frames each bay", async () => {
    const g = await wall(5, 3);
    const op = loadPlugin("openings", engine);
    await op.commands["openings-punch"](
      op.ctx(
        [
          (f: any) => ({ ...defaults(f), kind: "Rough openings", count: 2, rows: 2, spacing: "Centred, at a set gap" }), // eslint-disable-line @typescript-eslint/no-explicit-any
          (f: any) => ({ ...defaults(f), width: 0.6, height: 0.6, sill: 0.8, gap: 1.0, rowGap: 0.4, frame: true }), // eslint-disable-line @typescript-eslint/no-explicit-any
        ],
        { groups: [g] },
      ),
    );
    expect(op.toasts.at(-1)).toMatch(/^Punched 4 of 4 rough openings\. Framed the wall: /);
    expect((await engine.run({ cmd: "check" })).counts.windows).toBe(0);
    const hs = await holes(g);
    expect(hs).toHaveLength(4);
    // centred: 2 x 0.6 + 1.0 = 2.2 m, starting at (5 - 2.2) / 2 = 1.4 m
    expect(Math.min(...hs.flatMap((h) => h.map((p) => p[0])))).toBeCloseTo(1.4, 3);
    const names = await parts();
    // two bays of two stacked openings: kings and jacks per bay, a sill under and a header over each opening
    expect(count(names, "King stud")).toBe(4);
    expect(count(names, "Jack stud")).toBe(4);
    expect(count(names, "Header")).toBe(4);
    expect(count(names, "Sill")).toBe(4);
    expect(count(names, "Top plate")).toBe(2);
    expect(count(names, "Bottom plate")).toBe(1);
    // the solid wall is hidden behind its framing
    expect(((await engine.run({ cmd: "info" })).groups as Reply[]).find((x) => x.id === g)?.hidden ?? true).toBeTruthy();
  });

  it("frames the sample wall the way it's counted by hand", async () => {
    await engine.run({ cmd: "new" });
    const op = loadPlugin("openings", engine);
    await op.commands["openings-sample"](op.ctx());
    expect(op.toasts.at(-1)).toMatch(/^A 6 m wall framed round a door and three windows/);
    const names = await parts();
    // a door and three windows: four bays
    expect(count(names, "King stud")).toBe(8);
    expect(count(names, "Jack stud")).toBe(8);
    expect(count(names, "Header")).toBe(4);
    expect(count(names, "Sill")).toBe(3); // the door has none
    expect(count(names, "Bottom plate")).toBe(2); // cut at the door
    expect(count(names, "Top plate")).toBe(2);
    // common studs: the 16" layout over 6 m (15 places and one at the end), less those inside a bay's kings
    const W = 6;
    const grid: number[] = [];
    for (let x = 0; x <= W - T + 1e-9; x += 0.4064) grid.push(x);
    if (W - T - grid[grid.length - 1] > 1e-6) grid.push(W - T);
    const spread = (6 - 2.0 - 3 * 1.0) / 4;
    const bays = [[0.6, 1.5], ...[0, 1, 2].map((i) => [2.0 + spread + i * (1.0 + spread), 3.0 + spread + i * (1.0 + spread)])];
    const studs = grid.filter((x) => !bays.some(([a, b]) => x + T > a - 2 * T + 1e-4 && x < b + 2 * T - 1e-4));
    expect(count(names, "Stud")).toBe(studs.length);
    expect(names.filter((n) => n === "Wall")).toHaveLength(1); // the framed one is hidden, so not a part
  });

  it("says plainly what won't work", async () => {
    const g = await wall(3);
    const op = loadPlugin("openings", engine);
    await op.commands["openings-punch"](op.ctx([]));
    expect(op.toasts.at(-1)).toMatch(/^Pick one wall first/);
    const punch = (first: object, second: object = {}) => op.commands["openings-punch"](op.ctx([(f: any) => ({ ...defaults(f), ...first }), (f: any) => ({ ...defaults(f), ...second })], { groups: [g] })); // eslint-disable-line @typescript-eslint/no-explicit-any
    await punch({ count: 4 }, { width: 0.9 });
    expect(op.toasts.at(-1)).toMatch(/4 openings 0\.9 m wide don't fit in 3 m of wall/);
    await punch({ rows: 2 }, { height: 1.2, sill: 0.9, rowGap: 0.5 });
    expect(op.toasts.at(-1)).toMatch(/reaches 3\.8 m up the wall, and the wall is 2\.6 m tall/);
    await punch({ count: 1, spacing: "Centred, at a set gap" }, { width: 0.9 });
    expect(op.toasts.at(-1)).toBe("Punched 1 of 1 windows.");
    // a second window over the first: the engine refuses the overlap, and the plugin says why
    await punch({ count: 1, spacing: "Centred, at a set gap" }, { width: 0.9 });
    expect(op.toasts.at(-1)).toMatch(/^Punched 0 of 1 windows\. The rest didn't go in: there's already an opening there\./);
  });
});
