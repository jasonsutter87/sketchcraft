import { assemble } from "../../../kit/model.mjs";

const BASE_HEIGHT = 0.1;
const ROOF = { overhang: 0.1, rise: 0.45, thickness: 0.03 };
const DOOR = { thickness: 0.03, leaf: 0.6, gapAbove: 0.15, trim: 0.04 };
const WINDOW = { width: 0.6, height: 0.5, z: 1.1, frame: 0.04, depth: 0.03 };

export const meta = {
  id: "shed",
  name: "Garden shed",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "shed", "garden", "storage", "outbuilding", "workshop"],
  description: "A small gabled garden shed: cedar walls on a timber base, a pitched shingle-grey roof with an overhang, a handled door in the front and a window each side. 1.8 x 1.5 m on the walls, 1.9 m to the eaves and 2.45 m to the ridge by default (2 m and 1.7 m wider with the roof overhang).",
  params: {
    width: { default: 1.8, min: 1.2, max: 3, unit: "m" },
    depth: { default: 1.5, min: 1, max: 2.4, unit: "m" },
    wallHeight: { default: 1.9, min: 1.6, max: 2.2, unit: "m" },
    doors: { default: 1, options: [1, 2] },
  },
  size: (p) => [p.width + 2 * ROOF.overhang, p.depth + 2 * ROOF.overhang, p.wallHeight + ROOF.rise],
};

export const variants = {
  default: { params: {}, requests: ["a garden shed", "a small 1.8 by 1.5 m backyard shed with a gable roof", "a wooden storage shed with a door and windows"] },
  mini: { params: { width: 1.3, depth: 1.1, wallHeight: 1.7 }, requests: ["a tiny garden shed, 1.3 m", "a small tool shed for the corner of the yard"] },
  large: { params: { width: 2.6, depth: 2, wallHeight: 2.1, doors: 2 }, requests: ["a large workshop shed with double doors", "a 2.6 by 2 m garden shed with two doors"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, wallHeight: H, doors }) => {
  const front = -D / 2, wallBottom = BASE_HEIGHT, wallTop = wallBottom + H - BASE_HEIGHT, doorH = wallTop - wallBottom - DOOR.gapAbove;
  const doorW = DOOR.leaf * doors, leafX = (i) => -doorW / 2 + DOOR.leaf * (i + 0.5);
  const o = ROOF.overhang, eaves = [-W / 2 - o, W / 2 + o], plane = (x, z) => [x, front - o, z];
  return [
    k.box("Base", { at: [0, 0, 0], size: [W, D, BASE_HEIGHT], mat: "pine" }),
    k.box("Walls", { at: [0, 0, wallBottom], size: [W, D, wallTop - wallBottom], mat: "cedar" }),
    k.extrude("Roof", { points: [plane(eaves[0], wallTop), plane(eaves[1], wallTop), plane(0, wallTop + ROOF.rise)], dist: D + 2 * o, toward: [0, 1, 0], mat: "charcoal" }),
    k.group("Doors", ...Array.from({ length: doors }, (_, i) => k.door(`Door ${i + 1}`, { at: [leafX(i), front - DOOR.thickness / 2, wallBottom], w: DOOR.leaf - 0.004, h: doorH, t: DOOR.thickness, mat: "pine", handleSide: doors === 2 && i === 0 ? "right" : doors === 2 ? "left" : "right" }))),
    k.group("Windows", ...[-1, 1].map((side) => k.group("Window",
      k.box("Frame", { at: [side * (W / 2 + WINDOW.depth / 2), 0, WINDOW.z], size: [WINDOW.depth, WINDOW.width, WINDOW.height], mat: "paintedWhite" }),
      k.box("Glass", { at: [side * (W / 2 + WINDOW.depth), 0, WINDOW.z + WINDOW.frame], size: [0.006, WINDOW.width - 2 * WINDOW.frame, WINDOW.height - 2 * WINDOW.frame], mat: "glass" })))),
  ];
});
