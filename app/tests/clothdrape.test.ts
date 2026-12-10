// The Cloth drape download (#547) against the real engine (see pluginharness.ts; skipped without one): a tablecloth
// falls onto a table and hangs over its edges without poking through, the table unchanged; a curtain pinned along its
// top edge and gathered hangs in folds; and its sample.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

describe.skipIf(!bin)("Cloth drape", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** a group: a box from a to b */
  const box = async (name: string, [x0, y0, z0]: number[], [x1, y1, z1]: number[]) => {
    const g = await engine.run({ cmd: "begin_group", name });
    const f = await engine.run({ cmd: "polygon", points: [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]] });
    await engine.run({ cmd: "pushpull", face: f.face, distance: z1 - z0 });
    await engine.run({ cmd: "end_group" });
    return g.group as number;
  };
  const drape = async (selection: Record<string, number[]>, answers: Record<string, unknown> = {}) => {
    const p = loadPlugin("cloth-drape", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const answer = (f: any) => ({ ...defaults(f), ...answers });
    await p.commands["cloth-drape"](p.ctx([answer, answer, answer], selection));
    return p;
  };
  /** a group's points, from its triangles */
  const points = async (id: number) => {
    const r = await engine.run({ cmd: "triangles", ids: [id] });
    return (r.triangles as number[][]).flatMap((t) => [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)]);
  };
  const range = (ps: number[][], d: number) => [Math.min(...ps.map((p) => p[d])), Math.max(...ps.map((p) => p[d]))];
  const cloth = async () => ((await engine.run({ cmd: "info" })).groups as Reply[]).filter((g) => g.name === "Cloth");

  it("drops a tablecloth onto a table: it lies on the top, hangs over the edges, never inside, and the table is unchanged", async () => {
    await engine.run({ cmd: "new" });
    const table = await box("Table", [-0.5, -0.5, 0.7], [0.5, 0.5, 0.75]);
    const before = await engine.run({ cmd: "triangles", ids: [table] });
    const f = await engine.run({ cmd: "polygon", points: [[-0.8, -0.8, 1], [0.8, -0.8, 1], [0.8, 0.8, 1], [-0.8, 0.8, 1]] });
    const p = await drape({ faces: [f.face], groups: [table] }, { detail: "Coarse", seconds: 4 });
    expect(p.toasts.at(-1)).toMatch(/^Draped: [\d,]+ points, 0.004 m off what it falls on, (settled in|after) [\d.]+ s\. The face is hidden; one Undo puts it back\.$/);
    const [c] = await cloth();
    expect(p.out.selected).toEqual({ groups: [c.id] });
    const ps = await points(c.id);
    // the middle lies on the top, its thickness off it (a wrinkle or two aside), and never below that
    const middle = ps.filter((q) => Math.abs(q[0]) < 0.3 && Math.abs(q[1]) < 0.3);
    expect(middle.length).toBeGreaterThan(50);
    expect(middle.filter((q) => Math.abs(q[2] - 0.754) < 0.004).length / middle.length).toBeGreaterThan(0.9);
    for (const q of middle) expect(q[2]).toBeGreaterThan(0.7535);
    // its edges hang down past the top, above the ground
    const [zLo, zHi] = range(ps, 2);
    expect(zLo).toBeLessThan(0.6);
    expect(zLo).toBeGreaterThan(0);
    expect(zHi).toBeLessThan(0.8);
    // nothing poked into the table
    for (const q of ps) expect(Math.abs(q[0]) < 0.499 && Math.abs(q[1]) < 0.499 && q[2] > 0.701 && q[2] < 0.749).toBe(false);
    expect(await engine.run({ cmd: "triangles", ids: [table] })).toEqual(before);
  });

  it("hangs a curtain pinned along its top edge, gathered, in folds", async () => {
    await engine.run({ cmd: "new" });
    const f = await engine.run({ cmd: "polygon", points: [[0, 0, 0.2], [1.2, 0, 0.2], [1.2, 0, 2.2], [0, 0, 2.2]] });
    const p = await drape({ faces: [f.face] }, { pin: "Its top edge (a curtain)", gather: 60, detail: "Coarse", seconds: 2 });
    expect(p.toasts.at(-1)).toMatch(/^Draped:/);
    const [c] = await cloth();
    const ps = await points(c.id);
    const top = ps.filter((q) => q[2] > 2.19);
    // the top stays on its pins, pulled in to 60% about its middle
    const [xLo, xHi] = range(top, 0);
    expect(xHi - xLo).toBeCloseTo(0.72, 1);
    expect((xLo + xHi) / 2).toBeCloseTo(0.6, 3);
    // folds: in and out of its face, and they run down it
    const [yLo, yHi] = range(ps, 1);
    expect(yHi - yLo).toBeGreaterThan(0.05);
    const low = ps.filter((q) => q[2] < 0.6);
    expect(range(low, 1)[1] - range(low, 1)[0]).toBeGreaterThan(0.02);
    // it hangs its length: no stretching past its 2 m, nor bunched far up
    expect(range(ps, 2)[0]).toBeGreaterThan(0.1);
    expect(range(ps, 2)[0]).toBeLessThan(0.45);
  });

  it("says what to pick", async () => {
    await engine.run({ cmd: "new" });
    expect((await drape({})).toasts.at(-1)).toBe("Pick one face (the cloth) and what it falls on (groups or components), then try again.");
  });

  it("builds its sample: a tablecloth and a curtain", { timeout: 60000 }, async () => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("cloth-drape", engine);
    await p.commands["cloth-drape-sample"](p.ctx());
    // (a slow debug engine: two drapes, drawn as they go)
    expect(p.toasts.at(-1)).toMatch(/^A tablecloth \([\d,]+ points, 0.004 m off what it falls on, (settled in|after) [\d.]+ s\) and a gathered curtain\.$/);
    const names = ((await engine.run({ cmd: "info" })).groups as Reply[]).map((g) => g.name);
    for (const n of ["Table", "Wall", "Curtain rod", "Tablecloth", "Curtain"]) expect(names).toContain(n);
  });
});
