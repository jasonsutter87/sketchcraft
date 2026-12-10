// The Stairs: L, U and spiral download (#593) against the real engine (see pluginharness.ts; skipped without one): even
// risers to the height asked; an L turning on a landing halfway; a U coming back alongside; a spiral round its post;
// railings on the open side; turned to the way it climbs; and its sample.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

describe.skipIf(!bin)("Stairs: L, U and spiral", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** click the foot, then the way it climbs, and answer the form */
  const stairs = async (foot: number[], toward: number[], answers: Record<string, unknown>) => {
    const p = loadPlugin("stairs-shapes", engine);
    const t = p.tools["stairs-shapes"];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ctx = p.ctx([(f: any) => ({ ...defaults(f), ...answers })]);
    await t.start!(ctx);
    await t.click!(ctx, { point: foot });
    expect(p.out.hint).toBe("Click the way it climbs.");
    await t.move!(ctx, { point: toward });
    expect(p.out.preview).toEqual([[foot, toward]]);
    await t.click!(ctx, { point: toward });
    expect(p.out.finished).toBe(true);
    return p;
  };
  const groups = async () => (await engine.run({ cmd: "check" })).groups as Reply[];
  const named = async (name: string) => (await groups()).filter((g) => g.name === name);

  it("climbs an L: even risers, a landing halfway, the second flight turned, a railing on the open side", async () => {
    await engine.run({ cmd: "new" });
    const p = await stairs([0, 0, 0], [5, 0, 0], { shape: "L, turning left", rise: 2.7, riser: 0.18, width: 1, tread: 0.25 });
    expect(p.toasts.at(-1)).toBe("L, turning left stairs: 15 risers of 0.18 m up 2.7 m.");
    const [all] = await named("Stairs");
    expect(p.out.selected).toEqual({ groups: [all.id] });
    // 15 risers: 7 treads, the landing, 6 treads, then the floor above
    const [steps] = await named("Steps");
    const [landing] = await named("Landing");
    expect(landing.min).toEqual([1.75, -0.5, 0]);
    expect(landing.max[0]).toBeCloseTo(2.75, 6);
    expect(landing.max[2]).toBeCloseTo(8 * 0.18, 6);
    // the steps: the first flight along x from the foot, the second climbing +y (left) from the landing to 0.5 + 6 × 0.25
    expect(steps.min).toEqual([0, -0.5, 0]);
    expect(steps.max[1]).toBeCloseTo(2, 6);
    expect(steps.max[2]).toBeCloseTo(14 * 0.18, 6);
    // one railing, along the right (open) side and round the landing
    const rails = (await groups()).filter((g) => g.name === "Railing");
    expect(rails).toHaveLength(1);
    expect(rails[0].min[1]).toBeLessThan(-0.4);
    expect(rails[0].max[0]).toBeGreaterThan(2.6);
  });

  it("comes back alongside in a U, turned the way it climbs, with railings both sides", async () => {
    await engine.run({ cmd: "new" });
    // climbing toward +y: the stair's left is -x
    const p = await stairs([0, 0, 0], [0, 3, 0], { shape: "U, turning left", rise: 3, riser: 0.2, width: 1, tread: 0.3, railing: "Both sides" });
    expect(p.toasts.at(-1)).toBe("U, turning left stairs: 15 risers of 0.2 m up 3 m.");
    const [steps] = await named("Steps");
    // 7 treads up +y, the landing, 6 back down -y, 1.1 m to the left (-x)
    expect(steps.min[0]).toBeCloseTo(-1.6, 6);
    expect(steps.max[0]).toBeCloseTo(0.5, 6);
    expect(steps.min[1]).toBeCloseTo(0, 6);
    expect(steps.max[1]).toBeCloseTo(2.1, 6);
    const [landing] = await named("Landing");
    expect(landing.min[1]).toBeCloseTo(2.1, 6);
    expect(landing.max[1]).toBeCloseTo(3.1, 6);
    expect((await groups()).filter((g) => g.name === "Railing")).toHaveLength(2);
  });

  it("winds a spiral round its post, to the height asked", async () => {
    await engine.run({ cmd: "new" });
    const p = await stairs([2, 2, 0], [3, 2, 0], { shape: "Spiral, clockwise", rise: 2.7, radius: 1, tread: 0.25 });
    expect(p.toasts.at(-1)).toMatch(/^Spiral, clockwise stairs: 15 risers of 0\.18 m up 2\.7 m, turning \d+°\.$/);
    const turned = Number(/turning (\d+)°/.exec(p.toasts.at(-1)!)![1]);
    expect(turned).toBe(Math.round((14 * 0.25 * 180) / (0.66 * Math.PI)));
    const [post] = await named("Post");
    expect(post.max[2]).toBeCloseTo(2.7, 6);
    const [steps] = await named("Steps");
    expect(steps.max[2]).toBeCloseTo(14 * 0.18, 6);
    // within its radius round the centre
    for (const d of [0, 1]) {
      expect(steps.min[d]).toBeGreaterThanOrEqual(1 - 1e-6);
      expect(steps.max[d]).toBeLessThanOrEqual(3 + 1e-6);
    }
  });

  it("builds its sample: an L, a U and a spiral", async () => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("stairs-shapes", engine);
    await p.commands["stairs-shapes-sample"](p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^L, turning left stairs: .* U, turning left stairs: .* Spiral, anticlockwise stairs: .*°\.$/);
    expect(await named("Stairs")).toHaveLength(3);
  });
});
