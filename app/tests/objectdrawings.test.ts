// The Elevations & sections download (#593) against the real engine (see pluginharness.ts; skipped without one): one
// sheet for the picked thing with its elevations, top view and sections, at the largest standard scale that fits,
// labelled, with live overall dimensions; a typed scale; a component; and its sample.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

describe.skipIf(!bin)("Elevations & sections", () => {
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
  const draw = async (selection: Record<string, number[]>, answers: Record<string, unknown> = {}) => {
    const p = loadPlugin("object-drawings", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["object-drawings"](p.ctx([(f: any) => ({ ...defaults(f), ...answers })], selection));
    return p;
  };
  const sheets = async () => (await engine.run({ cmd: "sheets_info" })).sheets as Reply[];

  it("draws the picked cabinet: elevations, top, two sections, one fitting scale, labelled, with live dimensions", async () => {
    await engine.run({ cmd: "new" });
    const cab = await box("Cabinet", [2, 3, 0], [2.6, 3.4, 0.9]);
    await box("Chair", [5, 5, 0], [5.5, 5.5, 0.8]);
    const p = await draw({ groups: [cab] });
    // 0.9 m tall in a cell of A3 a little over 100 mm: 1:10 fits, 1:5 doesn't
    expect(p.toasts.at(-1)).toBe('"Drawings: Cabinet": 7 views at 1:10, 3 dimensions. Open it in Layout.');
    const [s] = await sheets();
    expect(s.name).toBe("Drawings: Cabinet");
    expect(s.paper.name).toBe("A3");
    const vps = (s.items as Reply[]).filter((i) => i.kind === "viewport");
    expect(vps.map((v) => v.label)).toEqual(["Front", "Right", "Back", "Left", "Top", "Section A–A", "Section B–B"]);
    expect(vps.every((v) => v.scale === 10)).toBe(true);
    // all on the paper, all about the cabinet's middle, clear of each other and of the title block (110 × 32, 10 in)
    for (const v of vps) {
      const [x, y, w, h] = v.rect_mm as number[];
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(420);
      expect(y + h).toBeLessThanOrEqual(297);
      expect(v.anchor).toEqual([2.3, 3.2, 0.45].map((c) => expect.closeTo(c, 9) as unknown as number));
    }
    const rects = [...vps, { rect_mm: [420 - 10 - 110, 297 - 10 - 32, 110, 32] }];
    for (const [i, a] of rects.entries())
      for (const b of rects.slice(i + 1)) {
        const [ax, ay, aw, ah] = a.rect_mm as number[];
        const [bx, by, bw, bh] = b.rect_mm as number[];
        expect(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay).toBe(true);
      }
    expect(vps[0].view).toMatchObject({ type: "elevation", dir: [0, -1, 0] });
    expect(vps[5].view).toMatchObject({ type: "section", normal: [0, 1, 0] });
    // the sheet draws: line work in every view (one view the engine can't draw would blank the page)
    const ir = await engine.run({ cmd: "sheet_ir", sheet: s.id });
    expect(ir.ok).toBe(true);
    expect(JSON.stringify(ir).length).toBeGreaterThan(5000);
    // the cabinet's width, height and depth, measured from the model
    const dims = (s.items as Reply[]).filter((i) => i.kind === "dimension");
    expect(dims.map((d) => d.measured.spans[0].value_m)).toEqual([0.6, 0.9, 0.4].map((v) => expect.closeTo(v, 6) as unknown as number));
    expect(dims.every((d) => d.measured.attached)).toBe(true);
    // live: stretch the cabinet and the width reads the new size
    await engine.run({ cmd: "scale", ids: [cab], center: [2, 3, 0], factor: [2, 1, 1] });
    const after = ((await sheets())[0].items as Reply[]).filter((i) => i.kind === "dimension");
    expect(after[0].measured.spans[0].value_m).toBeCloseTo(1.2, 6);
  });

  it("takes a typed scale, A4, no sections and no dimensions", async () => {
    await engine.run({ cmd: "new" });
    const cab = await box("Cabinet", [0, 0, 0], [0.6, 0.4, 0.9]);
    const p = await draw({ groups: [cab] }, { paper: "A4", scale: "1:25", sections: "None", dims: false });
    expect(p.toasts.at(-1)).toBe('"Drawings: Cabinet": 5 views at 1:25. Open it in Layout.');
    const [s] = await sheets();
    expect(s.paper.name).toBe("A4");
    expect((s.items as Reply[]).filter((i) => i.kind === "dimension")).toHaveLength(0);
  });

  it("draws a component placement where it's placed, with dimensions inside it", async () => {
    await engine.run({ cmd: "new" });
    const g = await box("Stool", [0, 0, 0], [0.4, 0.4, 0.45]);
    const c = await engine.run({ cmd: "make_component", ids: [g], name: "Stool" });
    const placed = await engine.run({ cmd: "place", component: c.component, at: [3, 1, 0] });
    const p = await draw({ instances: [placed.instance] });
    expect(p.toasts.at(-1)).toMatch(/^"Drawings: Stool": 7 views at 1:\d+, 3 dimensions\./);
    const [s] = await sheets();
    const vp = (s.items as Reply[]).find((i) => i.kind === "viewport")!;
    expect(vp.anchor).toEqual([3.2, 1.2, 0.225].map((v) => expect.closeTo(v, 9) as unknown as number));
    const dims = (s.items as Reply[]).filter((i) => i.kind === "dimension");
    expect(dims.map((d) => d.measured.spans[0].value_m)).toEqual([0.4, 0.45, 0.4].map((v) => expect.closeTo(v, 6) as unknown as number));
  });

  it("says when there's nothing to draw, and builds its sample", async () => {
    await engine.run({ cmd: "new" });
    expect((await draw({})).toasts.at(-1)).toBe("There's nothing to draw: pick a group or component, or draw something first.");
    const p = loadPlugin("object-drawings", engine);
    await p.commands["object-drawings-sample"](p.ctx());
    expect(p.toasts.at(-1)).toBe('"Drawings: Bookcase": 7 views at 1:20, 3 dimensions. Open it in Layout.');
  });
});
