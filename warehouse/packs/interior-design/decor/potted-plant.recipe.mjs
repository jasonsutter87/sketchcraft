import { assemble } from "../../../kit/model.mjs";
import { leafRing } from "../../../kit/fixtures.mjs";

const SOIL_DEPTH = 0.02;
const TRUNK_RADIUS = 0.018;
const LEAF_TILT_RISE = 0.002; // half a leaf's thickness: its top edge stands this far above its tip
const POTS = ["terracotta", "paintedWhite", "glazeBlue", "charcoal"];
// each kind: the pot (base radius, rim radius, height), a bare trunk's height, and rings of leaves (z above the soil, count (a multiple of 4), length, width, tilt in degrees)
const KINDS = {
  floor: { pot: { r1: 0.15, r2: 0.2, h: 0.35 }, trunk: 0.75, rings: [{ z: 0.75, count: 8, length: 0.28, width: 0.14, tilt: 40 }, { z: 0.95, count: 8, length: 0.3, width: 0.14, tilt: 30 }, { z: 1.15, count: 4, length: 0.22, width: 0.12, tilt: 60 }] },
  table: { pot: { r1: 0.05, r2: 0.07, h: 0.1 }, trunk: 0, rings: [{ z: 0, count: 8, length: 0.16, width: 0.05, tilt: 55 }, { z: 0.02, count: 8, length: 0.11, width: 0.04, tilt: 75 }] },
  snake: { pot: { r1: 0.1, r2: 0.14, h: 0.25 }, trunk: 0, rings: [{ z: 0, count: 8, length: 0.6, width: 0.07, tilt: 80 }, { z: 0, count: 4, length: 0.42, width: 0.06, tilt: 84 }] },
};
const rad = (deg) => (deg * Math.PI) / 180;
const reach = (kind) => Math.max(KINDS[kind].pot.r2, ...KINDS[kind].rings.map((r) => r.length * Math.cos(rad(r.tilt)) + LEAF_TILT_RISE));
const topOf = (kind) => KINDS[kind].pot.h + Math.max(...KINDS[kind].rings.map((r) => r.z + r.length * Math.sin(rad(r.tilt)) + LEAF_TILT_RISE));

export const meta = {
  id: "potted-plant",
  name: "Potted plant",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "plant", "potted plant", "houseplant", "pot", "greenery"],
  description: "A houseplant in a tapered pot: a floor plant on a slim trunk with rings of broad leaves (1.7 m), a small leafy table plant (23 cm) or a floor snake plant with tall upright blades (84 cm). Choose the pot.",
  params: {
    kind: { default: "floor", options: Object.keys(KINDS) },
    pot: { default: "terracotta", options: POTS },
  },
  size: (p) => [2 * reach(p.kind), 2 * reach(p.kind), topOf(p.kind)],
};

export const variants = {
  default: { params: {}, requests: ["a potted plant", "a tall floor plant in a terracotta pot", "a ficus style houseplant for the corner"] },
  table: { params: { kind: "table", pot: "paintedWhite" }, requests: ["a small table plant in a white pot", "a little succulent for the desk"] },
  snake: { params: { kind: "snake", pot: "glazeBlue" }, requests: ["a snake plant in a blue pot", "a tall upright floor plant with sword leaves"] },
};

export const build = (input) => assemble(meta, input, (k, { kind, pot }) => {
  const { pot: shape, trunk, rings } = KINDS[kind], soilTop = shape.h;
  return [
    k.frustum("Pot", { at: [0, 0, 0], r1: shape.r1, r2: shape.r2, h: shape.h, mat: pot }),
    k.cyl("Soil", { at: [0, 0, shape.h - SOIL_DEPTH], r: shape.r2 - SOIL_DEPTH, h: SOIL_DEPTH + 0.002, mat: "soil" }),
    ...(trunk ? [k.cyl("Trunk", { at: [0, 0, soilTop], r: TRUNK_RADIUS, h: trunk, mat: "walnut" })] : []),
    k.group("Leaves", ...rings.map((ring, i) => leafRing(k, { name: `Ring ${i + 1}`, at: [0, 0, soilTop + ring.z], count: ring.count, length: ring.length, width: ring.width, tilt: ring.tilt }))),
  ];
});
