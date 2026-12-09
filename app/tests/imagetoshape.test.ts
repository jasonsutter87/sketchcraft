// The Image to shape download (#546) against the real engine (see pluginharness.ts; skipped without one): its sample
// emblem traced into faces with holes, measured against the drawing it was made from.
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

const sample = { name: "sample-logo.png", bytes: fs.readFileSync(path.resolve(__dirname, "../../core/plugins/image-to-shape/sample-logo.png")) };
// sample-logo.png (tools: the script that drew it is in the PR): 900 x 600, the traced shapes from x 60 to 840
const K = 1 / 780; // metres a pixel, at the default width of 1 m
const BLANK = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAAAAADhZOFXAAAAEUlEQVR4nGP8zwABTFCaTAYASUEBDwbdLSQAAAAASUVORK5CYII="), (c) => c.charCodeAt(0));

describe.skipIf(!bin)("Image to shape", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** run the tool: the form answered with `answers` (over its defaults), then a click at `at` */
  const trace = async (answers: object, at = [2, 1, 0]) => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("image-to-shape", engine);
    const tool = p.tools["image-to-shape"];
    const ctx = p.ctx([(f: any) => ({ ...defaults(f), file: sample, ...answers })]); // eslint-disable-line @typescript-eslint/no-explicit-any
    await tool.start!(ctx);
    let previewed = 0;
    if (!p.out.finished) {
      await tool.move!(ctx, { point: at });
      previewed = p.out.preview.length;
      await tool.click!(ctx, { point: at });
    }
    return { ...p, previewed };
  };
  // each face with its area worked out from its outline (the engine rounds `area` to 0.001 m², too coarse for the dot)
  const shoelace = (pts: number[][]) => Math.abs(pts.reduce((s, [x, y], i, a) => s + x * a[(i + 1) % a.length][1] - a[(i + 1) % a.length][0] * y, 0)) / 2;
  const faces = async () =>
    ((await engine.run({ cmd: "faces", outlines: true })).faces as Reply[]).map((f): Reply => ({ ...f, area: shoelace(f.outer) - (f.inner as number[][][]).reduce((s, h) => s + shoelace(h), 0) }));

  it("traces the sample: three shapes, holes kept, an island in a hole its own shape, at the right size", async () => {
    const p = await trace({});
    expect(p.out.hint).toMatch(/^3 shapes, 3 holes, \d+ points, 1 m by 0\.6\d* m\. Click where its lower-left corner goes/);
    expect(p.previewed).toBeGreaterThan(50); // the outline followed the cursor
    expect(p.out.preview).toEqual([]); // and went when it was built
    expect(p.toasts.at(-1)).toMatch(/^Built 3 shapes with 3 holes\./);
    expect(p.out.finished).toBe(true);
    const fs = await faces();
    expect(fs).toHaveLength(3);
    for (const f of fs) {
      expect(f.normal).toEqual([0, 0, 1]); // flat, looking up
      for (const q of f.outer) expect(q[2]).toBeCloseTo(0, 9);
    }
    // its lower left where it was clicked
    const xs = fs.flatMap((f) => f.outer.map((q: number[]) => q[0]));
    const ys = fs.flatMap((f) => f.outer.map((q: number[]) => q[1]));
    expect(Math.min(...xs)).toBeCloseTo(2, 2);
    expect(Math.min(...ys)).toBeCloseTo(1, 2);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1, 3);
    // the ring: radii 120 and 60 px; the disc: 240 px less a mountain range (a polygon) and the sun (45 px)
    const byHoles = fs.slice().sort((a, b) => a.holes - b.holes || a.area - b.area);
    const [dot, ring, disc] = byHoles;
    expect(dot.holes).toBe(0);
    expect(dot.area / (Math.PI * 15 ** 2 * K * K)).toBeCloseTo(1, 1);
    expect(ring.holes).toBe(1);
    expect(ring.area / (Math.PI * (120 ** 2 - 60 ** 2) * K * K)).toBeCloseTo(1, 2);
    const mountains = shoelace([[130, 420], [230, 250], [290, 330], [360, 200], [470, 420]]);
    expect(disc.holes).toBe(2);
    expect(disc.area / ((Math.PI * (240 ** 2 - 45 ** 2) - mountains) * K * K)).toBeCloseTo(1, 2);
  });

  it("pushes the shapes up into closed solids, and drops specks", async () => {
    const p = await trace({ depth: 0.05, speck: 5 });
    // the dot in the sun is 30 px of a 900 px picture: under 5%, so it goes
    expect(p.toasts.at(-1)).toMatch(/^Built 2 shapes with 3 holes, pushed up into solids\./);
    const groups = (await engine.run({ cmd: "check" })).groups as Reply[];
    const shapes = groups.filter((g) => /^sample-logo \d$/.test(g.name));
    expect(shapes).toHaveLength(2);
    for (const g of shapes) {
      expect(g.closed).toBe(true);
      expect(g.size[2]).toBeCloseTo(0.05, 6);
    }
    expect(groups.find((g) => g.name === "sample-logo")).toBeTruthy();
  });

  it("smooths: stronger smoothing, fewer points, the same shapes", async () => {
    const points = async (smoothing: string) => Number((await trace({ smoothing })).out.hint!.match(/(\d+) points/)![1]);
    const [none, light, strong] = [await points("None"), await points("Light"), await points("Strong")];
    expect(none).toBeGreaterThan(light);
    expect(light).toBeGreaterThan(strong);
    expect(strong).toBeLessThan(400); // arcs, not pixel steps: a 240 px circle is a few dozen points
  });

  it("says plainly when there is nothing to trace, or the file isn't a picture", async () => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("image-to-shape", engine);
    const tool = p.tools["image-to-shape"];
    await tool.start!(p.ctx([(f: any) => ({ ...defaults(f), file: { name: "blank.png", bytes: BLANK } })])); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(p.toasts.at(-1)).toMatch(/^Nothing to trace: no dark parts at 50% grey/);
    expect(p.out.finished).toBe(true);
    await tool.start!(p.ctx([(f: any) => ({ ...defaults(f), file: { name: "notes.png", bytes: new TextEncoder().encode("not a picture") } })])); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(p.toasts.at(-1)).toBe("That file isn't a PNG or JPEG picture.");
    await tool.start!(p.ctx([null]));
    expect((await engine.run({ cmd: "info" })).counts?.faces ?? 0).toBe(0);
  });
});
