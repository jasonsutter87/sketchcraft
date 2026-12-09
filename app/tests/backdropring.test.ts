// The Backdrop ring download (#593) against the real engine (see pluginharness.ts; skipped without one): layers of
// skyline round the picked things, each further out, taller and paler; faces upright and looking in; the same seed
// makes the same ring; and its sample.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

describe.skipIf(!bin)("Backdrop ring", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  const house = async () => {
    const g = await engine.run({ cmd: "begin_group", name: "House" });
    const f = await engine.run({ cmd: "rect", from: [10, 20, 0], to: [20, 30, 0] });
    await engine.run({ cmd: "pushpull", face: f.face, distance: 6 });
    await engine.run({ cmd: "end_group" });
    return g.group as number;
  };
  const build = async (selection: Record<string, number[]>, answers: Record<string, unknown> = {}) => {
    const p = loadPlugin("backdrop-ring", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["backdrop-ring"](p.ctx([(f: any) => ({ ...defaults(f), ...answers })], selection));
    return p;
  };
  const layers = async (kind: string) => ((await engine.run({ cmd: "check" })).groups as Reply[]).filter((g) => g.name.startsWith(kind + " ")).sort((a, b) => a.name.localeCompare(b.name));
  const faces = async (group: number) => (await engine.run({ cmd: "faces", group, outlines: true })).faces as Reply[];

  it("rings the picked house: layers further out and taller, upright faces looking in, paler with distance", async () => {
    await engine.run({ cmd: "new" });
    const g = await house();
    const p = await build({ groups: [g] }, { kind: "Mountains", layers: 3, seed: 7 });
    // the house is 10 m across: half that × 4 is under the 30 m least
    expect(p.toasts.at(-1)).toBe("Mountains: 3 layers from 30 m to 54.7 m out, " + p.toasts.at(-1)!.split("out, ")[1]);
    expect(p.toasts.at(-1)).toMatch(/, [\d,]+ faces\. Seed 7: the same seed makes the same ring\.$/);
    const ls = await layers("Mountains");
    expect(ls).toHaveLength(3);
    const centre = [15, 25];
    const reach = (l: Reply) => Math.max(l.max[0] - centre[0], centre[0] - l.min[0]);
    expect(reach(ls[0])).toBeCloseTo(30, 0);
    expect(reach(ls[1])).toBeCloseTo(30 * 1.35, 0);
    expect(ls[1].max[2]).toBeGreaterThan(ls[0].max[2]);
    // standing on the house's ground
    for (const l of ls) expect(l.min[2]).toBeCloseTo(0, 6);
    // every face upright and looking in toward the middle
    for (const f of await faces(ls[0].id)) {
      expect(Math.abs(f.normal[2])).toBeLessThan(1e-3);
      const out = [f.center[0] - centre[0], f.center[1] - centre[1]];
      expect(f.normal[0] * out[0] + f.normal[1] * out[1]).toBeLessThan(0);
    }
    // each layer painted its own colour (paler further out)
    expect((await engine.run({ cmd: "info" })).materials).toEqual(expect.arrayContaining(["Backdrop mountains 1", "Backdrop mountains 2", "Backdrop mountains 3"]));
  });

  it("makes the same ring from the same seed, and another from another", async () => {
    const outline = async (seed: number) => {
      await engine.run({ cmd: "new" });
      await build({ groups: [await house()] }, { kind: "City skyline", layers: 1, seed });
      const [l] = await layers("City skyline");
      return (await faces(l.id)).map((f) => f.outer).sort();
    };
    const a = await outline(3);
    expect(await outline(3)).toEqual(a);
    expect(await outline(4)).not.toEqual(a);
  });

  it("takes a radius and height, and rings the whole model with nothing picked", async () => {
    await engine.run({ cmd: "new" });
    await house();
    const p = await build({}, { kind: "Forest edge", layers: 1, radius: 100, height: 12 });
    expect(p.toasts.at(-1)).toMatch(/^Forest edge: 1 layer from 100 m to 100 m out, /);
    const [l] = await layers("Forest edge");
    expect(l.max[0]).toBeCloseTo(115, 0);
    expect(l.max[2]).toBeLessThanOrEqual(12 * 1.05 + 1e-6);
  });

  it("says when there's nothing to ring, and builds its sample", async () => {
    await engine.run({ cmd: "new" });
    expect((await build({})).toasts.at(-1)).toBe("There's nothing to ring yet: draw something first.");
    const p = loadPlugin("backdrop-ring", engine);
    await p.commands["backdrop-ring-sample"](p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^City skyline: 3 layers from 48 m to /);
    expect(await layers("City skyline")).toHaveLength(3);
  });
});
