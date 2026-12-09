// The Walkers download (#593) against the real engine (see pluginharness.ts; skipped without one): a walker's feet on
// the path at an even speed, facing the way it goes round corners; walkers spaced round a loop; an open path walked
// back as a loop, or walked once with the walkers setting off in turn; and its sample.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

describe.skipIf(!bin)("Walkers", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** a figure: a 0.4 × 0.3 × 1.8 m box standing with its middle at (x, y) */
  const figure = async (name: string, x: number, y: number) => {
    const g = await engine.run({ cmd: "begin_group", name });
    const f = await engine.run({ cmd: "polygon", points: [[x - 0.2, y - 0.15, 0], [x - 0.2, y + 0.15, 0], [x + 0.2, y + 0.15, 0], [x + 0.2, y - 0.15, 0]] });
    await engine.run({ cmd: "pushpull", face: f.face, distance: 1.8 });
    await engine.run({ cmd: "end_group" });
    return g.group as number;
  };
  const walk = async (selection: Record<string, number[]>, answers: Record<string, unknown> = {}) => {
    const p = loadPlugin("walkers", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["walkers-walk"](p.ctx([(f: any) => ({ ...defaults(f), ...answers })], selection));
    return p;
  };
  /** where a walker's feet are, and its heading, at a time: its pose applied to where it stood */
  const at = async (id: number, time: number, from: number[]) => {
    const pose = ((await engine.run({ cmd: "anim_eval", time })).poses as Reply[]).find((p) => p.id === id)!;
    return { feet: from.map((v, i) => v + pose.position[i]), heading: pose.rotation[2] };
  };

  it("walks an open square path at an even speed, facing the way it goes, and walks back as a loop", async () => {
    await engine.run({ cmd: "new" });
    const g = await figure("Walker", 20, 20);
    // a 4 m leg along +X, then 4 m along +Y: 8 m
    const path = await engine.run({ cmd: "line", points: [[0, 0, 0], [4, 0, 0], [4, 4, 0]] });
    const p = await walk({ groups: [g], edges: path.edges }, { speed: 2, facing: "Right (+X)" });
    // there and back is a 16 m loop: 8 s
    expect(p.toasts.at(-1)).toBe("1 walker walks the 8 m path at 2 m/s: round in 8 s, looping. Play on the time bar shows them; Render… › Render video… makes the .mp4.");
    // it starts a hair along the first leg, so its loop never starts on a corner
    const from = [20, 20, 0];
    let s = await at(g, 1, from);
    expect(s.feet[0]).toBeCloseTo(2.01, 3);
    expect(s.feet[1]).toBeCloseTo(0, 6);
    expect(s.heading).toBeCloseTo(0, 6);
    s = await at(g, 3, from);
    expect(s.feet[0]).toBeCloseTo(4, 6);
    expect(s.feet[1]).toBeCloseTo(2.01, 3);
    expect(s.heading).toBeCloseTo(90, 6);
    // on the way back: down the second leg facing -Y
    s = await at(g, 5, from);
    expect(s.feet[0]).toBeCloseTo(4, 6);
    expect(s.feet[1]).toBeCloseTo(1.99, 3); // 10 m from the start: 2.01 m back down from the far end
    expect(Math.abs(((s.heading % 360) + 360) % 360 - 270)).toBeLessThan(1e-6);
    const info = await engine.run({ cmd: "anim_info" });
    expect(info.end).toBeCloseTo(8 - 1 / 24, 9);
  });

  it("spaces walkers round a loop and keeps them on it", async () => {
    await engine.run({ cmd: "new" });
    const a = await figure("A", 20, 20);
    const b = await figure("B", 22, 20);
    const path = await engine.run({ cmd: "line", points: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 0]] });
    const p = await walk({ groups: [a, b], edges: path.edges }, { speed: 1, gap: 5, facing: "Front (−Y)" });
    expect(p.toasts.at(-1)).toMatch(/^2 walkers walk the 40 m loop at 1 m\/s: round in 40 s, looping, 5 m apart\./);
    for (const t of [0, 7.5, 13, 26]) {
      const [sa, sb] = [await at(a, t, [20, 20, 0]), await at(b, t, [22, 20, 0])];
      // both on the square, 5 m apart along it
      for (const s of [sa, sb]) {
        const [x, y] = s.feet;
        expect(Math.min(Math.abs(x), Math.abs(x - 10), Math.abs(y), Math.abs(y - 10))).toBeLessThan(1e-6);
      }
    }
    // facing -Y now, so walking +X is a quarter turn anticlockwise from it
    const s = await at(a, 2, [20, 20, 0]);
    expect(s.heading).toBeCloseTo(90, 6);
  });

  it("walks an open path once with the walkers setting off in turn, then stops", async () => {
    await engine.run({ cmd: "new" });
    const a = await figure("A", 20, 20);
    const b = await figure("B", 22, 20);
    const path = await engine.run({ cmd: "line", points: [[0, 0, 0], [6, 0, 3]] }); // up a slope
    const p = await walk({ groups: [a, b], edges: path.edges }, { speed: 1, gap: 2, end: "Stop", facing: "Right (+X)" });
    const L = Math.hypot(6, 3);
    expect(p.toasts.at(-1)).toBe(`2 walkers walk the ${+L.toFixed(3)} m path at 1 m/s: to its end by ${+(L + 2).toFixed(1)} s, setting off 2 s apart. Play on the time bar shows them; Render… › Render video… makes the .mp4.`);
    // B waits at the start while A sets off; their feet follow the slope
    const [sa, sb] = [await at(a, 1, [20, 20, 0]), await at(b, 1, [22, 20, 0])];
    expect(sb.feet).toEqual([0, 0, 0].map((v, i) => expect.closeTo(v, 6) as unknown as number));
    expect(sa.feet[2]).toBeCloseTo(sa.feet[0] / 2, 6);
    expect(sa.feet[0]).toBeCloseTo(6 / L, 6);
  });

  it("says what to pick, and builds its sample", async () => {
    await engine.run({ cmd: "new" });
    expect((await walk({ groups: [1] })).toasts.at(-1)).toBe("Pick the walkers (groups or components) and the path's edges together, then try again.");
    const p = loadPlugin("walkers", engine);
    await p.commands["walkers-sample"](p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^3 walkers walk the [\d.]+ m loop at 1\.4 m\/s: round in [\d.]+ s, looping, 4 m apart\./);
    expect(((await engine.run({ cmd: "anim_eval", time: 3 })).poses as Reply[]).length).toBe(3);
  });
});
