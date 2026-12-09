// The Roof framing download (#545) against the real engine (see pluginharness.ts; skipped without one): a gable and a
// hip framed with rafters and checked by hand, Fink trusses at 600 mm over 8 m, Cut list reading every member, and a
// framing rebuilt from its kept settings.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

const T = 0.0381; // every member's thickness
const D2x8 = 0.1842;
const PLATE = 0.0889; // the birdsmouth's seat
const k = Math.tan(Math.PI / 6); // 30°
const heel = D2x8 * Math.sqrt(1 + k * k) - PLATE * k; // a 2x8 rafter's top over the wall's outside face
type Group = { id: number; name: string; closed: boolean; min: number[]; max: number[] };

describe.skipIf(!bin)("Roof framing", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** a fresh model with a roof over an 8 × 5 m outline at 3 m: 30°, 0.3 m overhang */
  const roof = async (kind: string) => {
    await engine.run({ cmd: "new" });
    const f = await engine.run({ cmd: "rect", from: [0, 0, 3], to: [8, 5, 3] });
    return (await engine.run({ cmd: "roof", face: f.face, kind, pitch: 30, overhang: 0.3 })).group as number;
  };
  const groups = async () => (await engine.run({ cmd: "check" })).groups as Group[];
  const members = async (name: string) => (await groups()).filter((g) => g.name === name);
  const framings = async () => (await groups()).filter((g) => g.name === "Roof framing");
  /** runs "Roof framing…" on `selection`, answering its form with its defaults and `answers`; `form` is the form it showed */
  const frame = async (selection: Record<string, number[]>, answers: Record<string, unknown> = {}) => {
    const p = loadPlugin("roof-framing", engine);
    let form: { fields: { id: string; value: unknown }[] } | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["roof-framing"](p.ctx([(f: any) => ((form = f), { ...defaults(f), ...answers })], selection));
    return { ...p, form: form as { fields: { id: string; value: unknown }[] } | null };
  };

  it("frames a gable with rafters: birdsmouths on the plate, heads on the ridge board, lengths right by hand", async () => {
    const r = await roof("gable");
    const p = await frame({ groups: [r] }, { spacing: 0.6 });
    // 8 m at 600 mm: centres 0.019 to 7.819 m (14), and one more at the far end: 15 pairs, a joist beside each pair
    expect(p.toasts.at(-1)).toMatch(/^Framed the gable roof, 5 m by 8 m at 30°: 30 rafters, 1 ridge board, 15 ceiling joists\./);
    const rafters = await members("Rafter");
    expect(rafters).toHaveLength(30);
    for (const g of [...rafters, ...(await members("Ridge board")), ...(await members("Ceiling joist"))]) expect(g.closed).toBe(true);
    // a rafter on the front: from the 0.3 m tail to its head on the ridge board's face, 2.5 - T/2 in
    const front = rafters.find((g) => g.max[1] < 2.5)!;
    expect(front.min[1]).toBeCloseTo(-0.3, 3);
    const [ridge] = await members("Ridge board");
    expect(front.max[1]).toBeCloseTo(ridge.min[1], 3);
    expect(ridge.max[1] - ridge.min[1]).toBeCloseTo(T, 3);
    expect(ridge.max[0] - ridge.min[0]).toBeCloseTo(8, 3);
    // its top edge, along the slope: (2.5 - T/2 + 0.3) run at 30°
    const fs = (await engine.run({ cmd: "faces", group: front.id, outlines: true })).faces as Reply[];
    const top = fs.find((f) => f.normal[2] > 0.8)!;
    const ys = top.outer.map((q: number[]) => q[1]);
    const zs = top.outer.map((q: number[]) => q[2]);
    expect(Math.hypot(Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs))).toBeCloseTo((2.5 - T / 2 + 0.3) / Math.cos(Math.PI / 6), 3);
    // the seat is level on the plate, a plate wide; the top over the wall's outside face is the heel over the plate
    const seat = fs.find((f) => f.normal[2] < -0.99 && Math.abs(f.center[2] - 3) < 1e-6)!;
    expect(seat).toBeTruthy();
    expect(seat.area).toBeCloseTo(PLATE * T, 3);
    const zAtWall = 3 + heel; // the top edge crosses y = 0 here
    const slopeZ = (y: number) => Math.max(...zs) - (Math.max(...ys) - y) * k;
    expect(slopeZ(0)).toBeCloseTo(zAtWall, 3);
    expect(p.out.selected).toEqual({ groups: [(await framings())[0].id] });
  });

  it("frames a hip: a ridge between the hips, hips one size deeper with their tops on the slopes, jacks out to them", async () => {
    const r = await roof("hip");
    const p = await frame({ groups: [r] }, { spacing: 0.6 });
    expect(p.toasts.at(-1)).toMatch(/^Framed the hip roof, 5 m by 8 m at 30°: .*4 hip rafters \(2x10\)/);
    const [ridge] = await members("Ridge board");
    expect(ridge.min[0]).toBeCloseTo(2.5, 3);
    expect(ridge.max[0]).toBeCloseTo(5.5, 3);
    const hips = await members("Hip rafter (2x10)");
    expect(hips).toHaveLength(4);
    // a hip's head is T short of the ridge's end along the diagonal: its top there is on both slopes
    const run = 2.5 - T / Math.SQRT2;
    for (const h of hips) {
      expect(h.closed).toBe(true);
      expect(h.max[2]).toBeCloseTo(3 + heel + run * k, 3);
    }
    const jacks = await members("Jack rafter");
    expect(jacks.length).toBeGreaterThan(8);
    // no jack reaches past its hip: the higher a jack, the nearer the middle of its side
    for (const j of jacks) expect(j.closed).toBe(true);
    // king commons up the middle of each end, to the ridge's ends
    const kings = (await members("Rafter")).filter((g) => g.max[0] < 2.6 || g.min[0] > 5.4).filter((g) => Math.abs((g.min[1] + g.max[1]) / 2 - 2.5) < 0.01);
    expect(kings.map((g) => +(g.max[0] < 2.6 ? g.max[0] : g.min[0]).toFixed(6)).sort()).toEqual([2.5, 5.5]);
  });

  it("builds Fink trusses at 600 mm over an 8 m span, every member a part Cut list reads", async () => {
    await engine.run({ cmd: "new" });
    const p = await frame({ groups: [] }, { style: "Gable", span: 8, length: 6, pitch: 25, overhang: 0.4, plate: 2.7, system: "Trusses", truss: "Fink", spacing: 0.6 });
    // 6 m at 600 mm: 11 trusses, each two top chords, a bottom chord and four webs
    expect(p.toasts.at(-1)).toMatch(/^Framed the gable roof, 8 m by 6 m at 25°: 22 top chords, 11 bottom chords, 44 webs\./);
    const [g] = await framings();
    const parts = (await engine.run({ cmd: "parts", ids: [g.id] })).parts as { name: string }[];
    expect(parts).toHaveLength(77);
    for (const m of (await groups()).filter((x) => ["Top chord", "Bottom chord", "Web"].includes(x.name))) expect(m.closed).toBe(true);
    // the webs stand between the chords: on the bottom chord (2x4 on the plate) and under the top chords
    const chordTop = 2.7 + 0.0889;
    for (const w of await members("Web")) {
      expect(w.min[2]).toBeGreaterThanOrEqual(chordTop - 1e-6);
      expect(w.max[2]).toBeLessThanOrEqual(2.7 + 4 * Math.tan((25 * Math.PI) / 180) + 1e-6);
    }
  });

  it("keeps its settings: pick the framing and frame again to rebuild it, in its place", async () => {
    const r = await roof("gable");
    await frame({ groups: [r] }, { spacing: 0.6 });
    const [first] = await framings();
    const p = await frame({ groups: [first.id] }, { system: "Trusses", truss: "King post" });
    expect(p.toasts.at(-1)).toMatch(/^Framed the gable roof, 5 m by 8 m at 30°: 30 top chords, 15 bottom chords, 15 webs\./);
    const after = await framings();
    expect(after).toHaveLength(1);
    expect(await members("Rafter")).toHaveLength(0);
    // the form came up with the first run's spacing
    expect(p.form!.fields.find((f) => f.id === "spacing")!.value).toBe(0.6);
    expect(p.form!.fields.find((f) => f.id === "system")!.value).toBe("Rafters");
  });

  it("says why it won't: trusses on a hip, a group that isn't a roof", async () => {
    const r = await roof("hip");
    expect((await frame({ groups: [r] }, { system: "Trusses" })).toasts.at(-1)).toBe("Trusses frame gable roofs. Frame a hip or a shed with rafters.");
    await engine.run({ cmd: "new" });
    const box = (await engine.run({ cmd: "wall", points: [[0, 0, 0], [3, 0, 0]], thickness: 0.2, height: 2.6, closed: false })).group;
    expect((await frame({ groups: [box] })).toasts.at(-1)).toMatch(/^That isn't a roof\./);
  });

  it("builds its sample: three framed roofs on walls", async () => {
    await engine.run({ cmd: "new" });
    const p = loadPlugin("roof-framing", engine);
    await p.commands["roof-framing-sample"](p.ctx([]));
    expect(p.toasts.at(-1)).toMatch(/^Framed three roofs, each 5 m by 7 m at 30°: a gable on rafters \(\d+ members\), a hip on rafters \(\d+\) and a gable on Fink trusses \(\d+\)/);
    expect(await framings()).toHaveLength(3);
    expect((await groups()).filter((g) => g.name === "Roof outline")).toHaveLength(0);
  });
});
