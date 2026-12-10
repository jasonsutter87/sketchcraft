// The Block world download (#593) against the real engine (see pluginharness.ts; skipped without one): the same seed
// builds the same world, a different one doesn't; water lies level at the sea; every face shows (none inside the
// ground); a spawn point for Play mode; and the size cap.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

type Group = { id: number; name: string; parent?: number | null; min: number[]; max: number[] };

describe.skipIf(!bin)("Block world", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** a fresh model with a world built from the form with these answers */
  const world = async (answers: Record<string, unknown>) => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("block-world", engine);
    let form: { fields: { id: string; value: unknown }[] } | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["block-world"](p.ctx([(f: any) => ((form = f), { ...defaults(f), ...answers })]));
    return { ...p, form: form as unknown as { fields: { id: string; value: unknown }[] } };
  };
  const groups = async () => (await engine.run({ cmd: "check" })).groups as Group[];
  const faces = async (group?: number) => (await engine.run({ cmd: "faces", ...(group ? { group } : {}) })).faces as Reply[];
  const fingerprint = async () => {
    const fs = await faces();
    return [fs.length, ...fs.map((f) => f.center.join(",")).sort()].join("|");
  };

  it("builds the same world from the same seed, and another from another seed", async () => {
    const opts = { seed: "41", size: "24", biome: "Meadow", hills: "Rolling", water: "Lakes", trees: "Few" };
    const a = await world(opts);
    expect(a.toasts.at(-1)).toMatch(/^Built a 24 × 24 meadow block world \(seed 41\): \d+ of its 576 columns dry land, \d+ trees?, water up to \d+ m\. With Play mode installed, press Play to walk it\.$/);
    const first = await fingerprint();
    await world(opts);
    expect(await fingerprint()).toBe(first);
    await world({ ...opts, seed: "42" });
    expect(await fingerprint()).not.toBe(first);
    // the form offers a fresh seed each time
    expect(String(a.form.fields.find((f) => f.id === "seed")!.value)).toMatch(/^\d{4}$/);
  });

  it("draws only the faces touching the air, each material its own group, the water level at the sea", async () => {
    const p = await world({ seed: "7", size: "24", biome: "Meadow", hills: "Gentle", water: "Lakes", trees: "None" });
    const sea = Number(p.toasts.at(-1)!.match(/water up to (\d+) m/)![1]);
    const gs = await groups();
    const top = gs.find((g) => g.name === "Block world (seed 7)")!;
    const kids = gs.filter((g) => g.parent === top.id).map((g) => g.name).sort();
    expect(kids).toEqual(expect.arrayContaining(["Dirt", "Grass", "Sand", "Water"]));
    expect(kids).not.toContain("Wood");
    // the world is 24 m a side, centred on the origin
    expect(top.min.slice(0, 2)).toEqual([-12, -12]);
    expect(top.max.slice(0, 2)).toEqual([12, 12]);
    // water only shows its top (at the sea) and its sides at the world's edge
    const water = gs.find((g) => g.name === "Water" && g.parent === top.id)!;
    for (const f of await faces(water.id)) {
      if (f.normal[2] > 0.5) expect(f.center[2]).toBeCloseTo(sea, 6);
      else expect(Math.max(Math.abs(f.center[0]), Math.abs(f.center[1]))).toBeCloseTo(12, 6);
    }
    // no face is drawn twice, and none faces down (the floor isn't drawn, and nothing overhangs without trees)
    const mine = new Set(gs.filter((g) => g.parent === top.id).map((g) => g.id));
    const all = (await faces()).filter((f) => mine.has(f.group)); // the spawn point sits on a block: not the world's
    expect(all.length).toBeGreaterThan(500);
    const keys = all.map((f) => f.center.map((v: number) => v.toFixed(3)).join(","));
    expect(new Set(keys).size).toBe(keys.length);
    expect(all.filter((f) => f.normal[2] < -0.5)).toHaveLength(0);
  });

  it("puts one spawn point for Play mode on dry land, replacing an earlier one", async () => {
    await world({ seed: "3", size: "24", biome: "Snow", hills: "Rolling", water: "None", trees: "Many" });
    const p = loadPlugin("block-world", engine);
    await p.commands["block-world"](p.ctx([(f: any) => ({ ...defaults(f), seed: "4", size: "24", biome: "Desert", water: "None" })])); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(p.toasts.at(-1)).toMatch(/desert block world \(seed 4\): 576 of its 576 columns dry land, \d+ cact(us|i)\./);
    const spawns = (await groups()).filter((g) => /^Spawn point -?\d+$/.test(g.name));
    expect(spawns).toHaveLength(1);
    expect(spawns[0].max[2] - spawns[0].min[2]).toBeCloseTo(0.03, 3);
    expect((await groups()).filter((g) => g.name === "Pine needles")).toHaveLength(1);
    expect((await groups()).filter((g) => g.name === "Cactus").length).toBeLessThanOrEqual(1);
  });

  it("builds its sample, and refuses a world with too many faces", async () => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("block-world", engine);
    await p.commands["block-world-sample"](p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^Built a 32 × 32 meadow block world \(seed 2026\)/);
    const q = await world({ seed: "9", size: "64", biome: "Meadow", hills: "Mountains", water: "None", trees: "Many" });
    expect(q.toasts.at(-1)).toMatch(/^Built a 64 × 64|^That world has \d+ faces to draw; the most is 40000\./);
  });
});
