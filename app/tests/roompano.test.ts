// The Room from a 360° photo download (#593) against the real engine (see pluginharness.ts; skipped without one): the
// sample photo goes up on a sphere that reads the right way round from inside, and tracing the sample room's corners
// on it builds walls round a floor of its real size and height (tools/plugins/make-room-360.mjs drew that room).
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script, no types
import { CAMERA, ROOM } from "../../tools/plugins/make-room-360.mjs";
import { bin, defaults, loadPlugin, startEngine, type Engine, type Reply } from "./pluginharness";

const sample = new Uint8Array(fs.readFileSync(path.resolve(__dirname, "../../core/plugins/room-pano/room-360.jpg")));
type V = [number, number, number];

describe.skipIf(!bin)("Room from a 360° photo", () => {
  let engine: Engine;
  beforeAll(() => {
    engine = startEngine();
  });
  afterAll(() => engine.stop());

  /** put the sample up from a camera this high */
  const putUp = async (height = CAMERA[2]) => {
    const p = loadPlugin("room-pano", engine);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await p.commands["room-pano-sample"](p.ctx([(f: any) => ({ ...defaults(f), photo: { name: "room-360.jpg", bytes: sample }, height })]));
    return p;
  };
  const state = async () => JSON.parse((await engine.run({ cmd: "plugin_data", plugin: "room-pano" })).value as string);
  /** the point on the photo the way `to` is from the camera */
  const onPhoto = (s: { c: V; r: number }, to: V): V => {
    const d = [0, 1, 2].map((k) => to[k] - s.c[k]);
    const l = Math.hypot(...d);
    return [0, 1, 2].map((k) => s.c[k] + (d[k] / l) * s.r) as V;
  };

  it("puts the photo up round the camera, looking in, the right way round from inside", async () => {
    await engine.run({ cmd: "new" });
    const p = await putUp();
    expect(p.toasts.at(-1)).toMatch(/^The photo is up. Click the 360° photo tab/);
    const s = await state();
    expect(s.c).toEqual(CAMERA);
    expect(s.r).toBeCloseTo(1.2);
    const faces = ((await engine.run({ cmd: "faces" })).faces as Reply[]).filter((f) => f.group === s.group);
    expect(faces).toHaveLength(64 * 32);
    // every face looks in, at the camera
    expect(faces.every((f) => f.normal.reduce((sum: number, n: number, k: number) => sum + n * (f.center[k] - s.c[k]), 0) < 0)).toBe(true);
    // the picture turns clockwise (seen from above) as it goes right, as a panorama does: u = -azimuth / 360°
    const uv = (await engine.run({ cmd: "texture_uv", faces: faces.map((f) => f.id) })).uv as Record<string, number[][]>;
    for (const f of faces.filter((x) => Math.abs(x.center[2] - s.c[2]) < 0.1 && Math.abs(Math.sin(Math.atan2(x.center[1], x.center[0]))) < 0.95)) {
      const az = Math.atan2(f.center[1] - s.c[1], f.center[0] - s.c[0]);
      const u = uv[f.id].reduce((sum, q) => sum + q[0], 0) / uv[f.id].length;
      const want = (((-az / (2 * Math.PI)) % 1) + 1) % 1;
      const off = Math.abs(u - want) % 1;
      expect(Math.min(off, 1 - off)).toBeLessThan(0.02);
    }
    // a scene to stand in it
    expect((await engine.run({ cmd: "info" })).views).toContain("360° photo");
  });

  it("traces the sample room to its real size: four corners on the floor, one on the ceiling line", async () => {
    await engine.run({ cmd: "new" });
    await putUp();
    const s = await state();
    const p = loadPlugin("room-pano", engine);
    const t = p.tools["room-pano-trace"];
    const ctx = p.ctx();
    await t.start!(ctx);
    expect(p.out.hint).toMatch(/^Click the corners where the walls meet the floor/);
    const [x0, y0] = ROOM.min;
    const [x1, y1] = ROOM.max;
    const corners: V[] = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
    // a click off the photo, and one above the floor, don't count
    await t.click!(ctx, { point: [9, 9, 0] });
    expect(p.out.hint).toMatch(/^Click on the photo/);
    await t.click!(ctx, { point: onPhoto(s, [x1, 0, 2]) });
    expect(p.out.hint).toMatch(/^That's above the floor/);
    for (const c of corners) await t.click!(ctx, { point: onPhoto(s, c) });
    expect((p.out.preview as unknown[]).length).toBe(3 * 16);
    await t.click!(ctx, { point: onPhoto(s, corners[0]) });
    expect(p.out.hint).toMatch(/^Now click where a wall meets the ceiling/);
    expect((p.out.preview as unknown[]).length).toBe(4 * 16);
    // the ceiling over the window wall
    await t.click!(ctx, { point: onPhoto(s, [x1, 0.3, ROOM.max[2]]) });
    expect(p.out.finished).toBe(true);
    expect(p.toasts.at(-1)).toBe("Room from 360° photo: 4 walls, 20.0 m² of floor, 2.60 m high. Hide the 360° photo group to see it.");
    // the walls stand outside the traced floor: their box is the room plus a wall's thickness all round
    const room = ((await engine.run({ cmd: "check" })).groups as Reply[]).find((g) => g.name === "Room from 360° photo")!;
    expect(room.min).toEqual([x0 - 0.1, y0 - 0.1, 0].map((v) => expect.closeTo(v, 3) as unknown as number));
    expect(room.max).toEqual([x1 + 0.1, y1 + 0.1, 2.6].map((v) => expect.closeTo(v, 3) as unknown as number));
    expect(p.out.selected).toEqual({ groups: [room.id] });
  });

  it("asks for the photo first", async () => {
    await engine.run({ cmd: "new" });
    await engine.run({ cmd: "plugin_data", plugin: "room-pano", value: "" });
    const p = loadPlugin("room-pano", engine);
    await p.tools["room-pano-trace"].start!(p.ctx());
    expect(p.toasts.at(-1)).toMatch(/^Put a 360° photo up first/);
    expect(p.out.finished).toBe(true);
  });
});
