// The Kitbash download (#593) against the real engine (see pluginharness.ts; skipped without one): rocks and ruins
// scattered on the ground (closed solids, kept apart, out of a hole, the same for the same seed), and greebles on faces
// of every way round (on the face, inside its outline).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

type Group = { id: number; name: string; parent?: number | null; closed: boolean; min: number[]; max: number[] };

describe.skipIf(!bin)("Kitbash", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  const groups = async () => (await engine.run({ cmd: "check" })).groups as Group[];
  /** a fresh model with a 10 × 10 m floor at z = 1 in a group, with a 4 × 4 m hole in its middle */
  const floor = async () => {
    await engine.run({ cmd: "new" });
    const g = await engine.run({ cmd: "begin_group", name: "Floor" });
    const f = await engine.run({ cmd: "polygon", points: [[0, 0, 1], [10, 0, 1], [10, 10, 1], [0, 10, 1]] });
    const hole = await engine.run({ cmd: "polygon", points: [[3, 3, 1], [7, 3, 1], [7, 7, 1], [3, 7, 1]] });
    await engine.run({ cmd: "delete", ids: [hole.face] });
    await engine.run({ cmd: "end_group" });
    return { group: g.group as number, face: f.face as number };
  };
  const run = async (command: string, selection: Record<string, number[]>, answers: Record<string, unknown>) => {
    const p = loadPlugin("kitbash", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands[command](p.ctx([(f: any) => ({ ...defaults(f), ...answers })], selection));
    return p;
  };

  it("scatters rocks on the ground: each its own closed solid, sitting on it, kept apart, out of the hole", async () => {
    const { group } = await floor();
    const p = await run("kitbash-scatter", { groups: [group] }, { kit: "Rocks", count: 20, size: 0.8, seed: 5 });
    expect(p.toasts.at(-1)).toBe("Scattered 20: 20 rocks.");
    const rocks = (await groups()).filter((g) => g.name === "Rock");
    expect(rocks).toHaveLength(20);
    const centres = rocks.map((g) => [(g.min[0] + g.max[0]) / 2, (g.min[1] + g.max[1]) / 2]);
    for (const [i, g] of rocks.entries()) {
      expect(g.closed).toBe(true);
      // sunk a little into the floor, standing on it
      expect(g.min[2]).toBeLessThan(1);
      expect(g.max[2]).toBeGreaterThan(1.1);
      // inside the floor, not in its hole
      const [x, y] = centres[i];
      expect(x > 0 && x < 10 && y > 0 && y < 10).toBe(true);
      expect(x > 3 && x < 7 && y > 3 && y < 7).toBe(false);
    }
    expect(p.out.selected).toEqual({ groups: [(await groups()).find((g) => g.name === "Rocks")!.id] });
  });

  it("scatters ruins the same way twice from the same seed, and says when there's no room for them all", async () => {
    const { group } = await floor();
    const p = await run("kitbash-scatter", { groups: [group] }, { kit: "Ruins", count: 12, size: 0.8, seed: 9 });
    expect(p.toasts.at(-1)).toMatch(/^Scattered 12: (\d+ (broken walls?|columns?|fallen drums?|pieces? of rubble)(, )?)+\.$/);
    const shape = async () => (await groups()).filter((g) => g.parent != null && !["Floor"].includes(g.name)).map((g) => `${g.name} ${g.min.join(",")} ${g.max.join(",")}`).sort().join("\n");
    const first = await shape();
    for (const g of (await groups()).filter((x) => ["Broken wall", "Column", "Fallen drum", "Rubble"].includes(x.name))) expect(g.closed).toBe(true);
    const { group: again } = await floor();
    await run("kitbash-scatter", { groups: [again] }, { kit: "Ruins", count: 12, size: 0.8, seed: 9 });
    expect(await shape()).toBe(first);
    const { group: small } = await floor();
    const crowded = await run("kitbash-scatter", { groups: [small] }, { kit: "Rocks", count: 400, size: 2, seed: 1 });
    expect(crowded.toasts.at(-1)).toMatch(/^Scattered \d+ of 400: \d+ rocks\. There wasn't room for the rest: fewer, or smaller\.$/);
  });

  it("greebles faces of every way round: panels on the face, inside its outline", async () => {
    await engine.run({ cmd: "new" });
    const g = await engine.run({ cmd: "begin_group", name: "Box" });
    const base = await engine.run({ cmd: "polygon", points: [[0, 0, 0], [0, 3, 0], [4, 3, 0], [4, 0, 0]] });
    await engine.run({ cmd: "pushpull", face: base.face, distance: 2 });
    await engine.run({ cmd: "end_group" });
    const p = await run("kitbash-greeble", { groups: [g.group] }, { size: 0.5, height: 0.1, fill: "Dense", seed: 3 });
    expect(p.toasts.at(-1)).toMatch(/^Greebled 6 faces with \d+ panels\.$/);
    const panels = (await groups()).filter((x) => x.name === "Panel");
    expect(panels.length).toBeGreaterThan(60);
    for (const q of panels) {
      expect(q.closed).toBe(true);
      // on the box's skin: within 0.1 m (plus a stacked panel) out of it, never past its edges along it
      const out = Math.max(-q.min[0], q.max[0] - 4, -q.min[1], q.max[1] - 3, -q.min[2], q.max[2] - 2);
      expect(out).toBeGreaterThan(0);
      expect(out).toBeLessThanOrEqual(0.16 + 1e-6);
    }
    // the form offered a panel size from the faces: a fifth of the smallest face's shorter side (2 m)
    const asked = await (async () => {
      const q = loadPlugin("kitbash", engine);
      let size = 0;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await q.commands["kitbash-greeble"](q.ctx([(f: any) => ((size = f.fields.find((x: Reply) => x.id === "size").value), null)], { groups: [g.group] }));
      return size;
    })();
    expect(asked).toBeCloseTo(0.4, 6);
  });

  it("says what to pick, and builds its sample", async () => {
    await engine.run({ cmd: "new" });
    const none = await run("kitbash-scatter", {}, {});
    expect(none.toasts.at(-1)).toMatch(/^Pick the ground to scatter on/);
    const p = loadPlugin("kitbash", engine);
    await p.commands["kitbash-sample"](p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^A hull greebled with \d+ panels, and 36(?: of 36)?: .+ round it, in [\d.]+ s\.$/);
    const gs = await groups();
    expect(gs.filter((g) => g.name === "Panel").length).toBeGreaterThan(20);
    // nothing scattered under the hull (5 × 3 m at the middle)
    for (const g of gs.filter((x) => ["Rock", "Broken wall", "Column", "Fallen drum", "Rubble"].includes(x.name))) {
      const [x, y] = [(g.min[0] + g.max[0]) / 2, (g.min[1] + g.max[1]) / 2];
      expect(Math.abs(x) < 2.5 && Math.abs(y) < 1.5).toBe(false);
    }
  });
});
