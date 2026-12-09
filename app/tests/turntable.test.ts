// The Turntable download (#593) against the real engine (see pluginharness.ts; skipped without one): a full turn keyed
// on the spin alone, at an even speed, either way; a range that loops without a repeated frame; several picked turned
// together; and its sample.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

describe.skipIf(!bin)("Turntable", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** a group: a box from a to b */
  const box = async (name: string, [x0, y0]: number[], [x1, y1]: number[]) => {
    const g = await engine.run({ cmd: "begin_group", name });
    const f = await engine.run({ cmd: "polygon", points: [[x0, y0, 0], [x0, y1, 0], [x1, y1, 0], [x1, y0, 0]] });
    await engine.run({ cmd: "pushpull", face: f.face, distance: 1 });
    await engine.run({ cmd: "end_group" });
    return g.group as number;
  };
  const turn = async (selection: Record<string, number[]>, answers: Record<string, unknown> = {}) => {
    const p = loadPlugin("turntable", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["turntable"](p.ctx([(f: any) => ({ ...defaults(f), ...answers })], selection));
    return p;
  };
  const at = async (time: number) => (await engine.run({ cmd: "anim_eval", time })).poses as Reply[];

  it("keys a full turn on the spin, at an even speed, and a range that loops without repeating a frame", async () => {
    await engine.run({ cmd: "new" });
    const g = await box("Statue", [0, 0], [2, 1]);
    const p = await turn({ groups: [g] }, { seconds: 8, fps: "24" });
    expect(p.toasts.at(-1)).toBe("Statue turns once in 8 s, anticlockwise: 192 frames at 24 fps, looping. Play on the time bar shows it; Render… › Render video… makes the .mp4.");
    for (const [t, deg] of [[0, 0], [2, 90], [4, 180], [6, 270]]) {
      const [pose] = await at(t);
      expect(pose.id).toBe(g);
      expect(pose.rotation[2]).toBeCloseTo(deg, 6);
      expect(pose.position).toEqual([0, 0, 0]);
      // about its own middle
      expect(pose.pivot[0]).toBeCloseTo(1, 6);
      expect(pose.pivot[1]).toBeCloseTo(0.5, 6);
    }
    const info = await engine.run({ cmd: "anim_info" });
    expect(info.fps).toBe(24);
    expect(info.start).toBeCloseTo(0, 9);
    expect(info.end).toBeCloseTo(8 - 1 / 24, 9);
    expect(p.out.selected).toEqual({ groups: [g] });
  });

  it("turns clockwise, more than once, and replaces an earlier spin but keeps the other keys", async () => {
    await engine.run({ cmd: "new" });
    const g = await box("Statue", [0, 0], [2, 1]);
    await engine.run({ cmd: "anim_key", ids: [g], time: 0, channels: ["pz"], values: { pz: 0 }, interp: "linear" });
    await engine.run({ cmd: "anim_key", ids: [g], time: 4, channels: ["pz"], values: { pz: 2 } });
    await turn({ groups: [g] }, { seconds: 5 });
    const p = await turn({ groups: [g] }, { seconds: 2, turns: 2, direction: "Clockwise", fps: "30" });
    expect(p.toasts.at(-1)).toMatch(/^Statue turns 2 times in 4 s, clockwise: 120 frames at 30 fps, looping\./);
    const [pose] = await at(1);
    expect(pose.rotation[2]).toBeCloseTo(-180, 6);
    expect(pose.position[2]).toBeCloseTo(0.5, 6); // the lift is still keyed
  });

  it("turns several picked together, grouped, about their shared middle", async () => {
    await engine.run({ cmd: "new" });
    const a = await box("A", [0, 0], [1, 1]);
    const b = await box("B", [3, 0], [4, 1]);
    const p = await turn({ groups: [a, b] });
    expect(p.toasts.at(-1)).toMatch(/^Turntable turns once/);
    const [pose] = await at(2);
    expect(pose.id).not.toBe(a);
    expect(pose.pivot[0]).toBeCloseTo(2, 6);
    const groups = (await engine.run({ cmd: "check" })).groups as Reply[];
    expect(groups.find((x) => x.id === a)!.parent).toBe(pose.id);
  });

  it("says what to pick, and builds its sample turning", async () => {
    await engine.run({ cmd: "new" });
    expect((await turn({})).toasts.at(-1)).toBe("Pick what to turn: a group or a component (or several, to turn together).");
    const p = loadPlugin("turntable", engine);
    await p.commands["turntable-sample"](p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^The little house turns once in 8 s/);
    const poses = await at(4);
    expect(poses).toHaveLength(1);
    expect(poses[0].rotation[2]).toBeCloseTo(180, 6);
  });
});
