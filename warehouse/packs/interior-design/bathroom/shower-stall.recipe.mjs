import { assemble } from "../../../kit/model.mjs";

const TRAY_HEIGHT = 0.08;
const TILE_WALL = 0.02;
const FRAME = 0.03;
const GLASS = { thickness: 0.01, bottom: 0.1 };
const DOOR_HANDLE = { size: [0.015, 0.03, 0.25], z: 1, fromEdge: 0.1 };
const DRAIN_RADIUS = 0.04;
const DRAIN_HEIGHT = 0.004;
const VALVE = { radius: 0.035, length: 0.03, z: 1.1, fromWall: 0.02 };
const PIPE = { radius: 0.012, from: 1, fromWall: 0.04, inset: 0.15 };
const HEAD = { radius: 0.1, thickness: 0.02, below: 0.22, arm: 0.25, armSize: 0.02 };

export const meta = {
  id: "shower-stall",
  name: "Shower stall",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "shower", "stall", "glass", "enclosure", "fixture"],
  description: "A corner shower stall: porcelain tray with a drain, tiled back and left walls, a framed glass door and a fixed glass panel, with a chrome shower head and valve. 90 x 90 cm and 2.1 m tall by default.",
  params: {
    width: { default: 0.9, min: 0.7, max: 1.6, unit: "m" },
    depth: { default: 0.9, min: 0.7, max: 1.2, unit: "m" },
    height: { default: 2.1, min: 1.9, max: 2.4, unit: "m" },
  },
  size: (p) => [p.width, p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a shower stall with a glass door", "a 90 x 90 cm corner shower with tile walls", "a walk-in shower enclosure with a shower head"] },
  compact: { params: { width: 0.8, depth: 0.8 }, requests: ["a small 80 cm shower stall", "a compact glass shower cabin"] },
  large: { params: { width: 1.2, depth: 0.9 }, requests: ["a large 1.2 m wide shower stall", "a roomy glass shower enclosure, 120 by 90"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H }) => {
  const halfW = W / 2, halfD = D / 2, wallH = H - TRAY_HEIGHT, glassH = H - FRAME - GLASS.bottom;
  const bar = (name, z) => k.box(name, { at: [0, -halfD + FRAME / 2, z], size: [W, FRAME, FRAME], mat: "chrome" });
  const headX = -halfW + PIPE.inset, headY = halfD - PIPE.fromWall - HEAD.arm, headZ = H - HEAD.below;
  return [
    k.box("Tray", { at: [0, 0, 0], size: [W, D, TRAY_HEIGHT], mat: "porcelain" }),
    k.cyl("Drain", { at: [0, 0, TRAY_HEIGHT], r: DRAIN_RADIUS, h: DRAIN_HEIGHT, mat: "chrome" }),
    k.box("Back wall", { at: [0, halfD - TILE_WALL / 2, TRAY_HEIGHT], size: [W, TILE_WALL, wallH], mat: "tile" }),
    k.box("Left wall", { at: [-halfW + TILE_WALL / 2, 0, TRAY_HEIGHT], size: [TILE_WALL, D, wallH], mat: "tile" }),
    k.group("Glass enclosure",
      k.box("Door glass", { at: [0, -halfD + FRAME / 2, GLASS.bottom], size: [W - FRAME, GLASS.thickness, glassH], mat: "glass" }),
      k.box("Side glass", { at: [halfW - GLASS.thickness / 2, 0, GLASS.bottom], size: [GLASS.thickness, D - 2 * FRAME, glassH], mat: "glass" }),
      bar("Top bar", H - FRAME), bar("Bottom bar", GLASS.bottom - FRAME),
      k.box("Door handle", { at: [halfW - DOOR_HANDLE.fromEdge, -halfD + FRAME / 2 - GLASS.thickness / 2 - DOOR_HANDLE.size[1] / 2 + FRAME / 2, DOOR_HANDLE.z], size: DOOR_HANDLE.size, mat: "chrome" })),
    k.group("Shower",
      k.cyl("Pipe", { at: [headX, halfD - PIPE.fromWall, PIPE.from], r: PIPE.radius, h: headZ - PIPE.from, mat: "chrome" }),
      k.box("Arm", { at: [headX, headY + HEAD.arm / 2 - HEAD.armSize / 2, headZ + HEAD.thickness - HEAD.armSize], size: [HEAD.armSize, HEAD.arm, HEAD.armSize], mat: "chrome" }),
      k.cyl("Head", { at: [headX, headY, headZ], r: HEAD.radius, h: HEAD.thickness, mat: "chrome" }),
      k.cyl("Valve", { at: [headX, halfD - TILE_WALL - VALVE.length, VALVE.z], r: VALVE.radius, h: VALVE.length, axis: "y", mat: "chrome" })),
  ];
});
