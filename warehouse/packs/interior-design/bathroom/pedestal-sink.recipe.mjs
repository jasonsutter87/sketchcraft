import { assemble } from "../../../kit/model.mjs";
import { FAUCET_RISE, faucet } from "../../../kit/fixtures.mjs";

const BOWL_HEIGHT = 0.15;
const BOWL_WALL = 0.05;
const BOWL_FLOOR = 0.05;
const DRAIN_RADIUS = 0.02;
const COLUMN = { footRadius: 0.13, footHeight: 0.06, bottomRadius: 0.1, topRadius: 0.07 };
const FAUCET_FROM_BACK = 0.05;
const FAUCET_REACH = 0.11;

export const meta = {
  id: "pedestal-sink",
  name: "Pedestal sink",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "sink", "pedestal", "basin", "fixture", "porcelain"],
  description: "A porcelain pedestal sink: a hollow rectangular basin with a drain and chrome faucet on a tapered column and round foot. 55 x 45 cm with the rim 85 cm up by default.",
  params: {
    width: { default: 0.55, min: 0.4, max: 0.7, unit: "m" },
    depth: { default: 0.45, min: 0.35, max: 0.55, unit: "m" },
    rimHeight: { default: 0.85, min: 0.78, max: 0.92, unit: "m" },
  },
  size: (p) => [p.width, p.depth, p.rimHeight + FAUCET_RISE],
};

export const variants = {
  default: { params: {}, requests: ["a pedestal sink", "a porcelain pedestal basin with a chrome faucet", "a bathroom sink on a pedestal, rim at 85 cm"] },
  compact: { params: { width: 0.45, depth: 0.35 }, requests: ["a small 45 cm pedestal sink", "a compact cloakroom pedestal basin"] },
  wide: { params: { width: 0.68, depth: 0.5 }, requests: ["a wide 68 cm pedestal sink", "a large pedestal basin for a master bath"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, rimHeight }) => {
  const bowlZ = rimHeight - BOWL_HEIGHT, columnTop = bowlZ;
  return [
    k.cyl("Foot", { at: [0, 0, 0], r: COLUMN.footRadius, h: COLUMN.footHeight, mat: "porcelain" }),
    k.frustum("Column", { at: [0, 0, COLUMN.footHeight], r1: COLUMN.bottomRadius, r2: COLUMN.topRadius, h: columnTop - COLUMN.footHeight, mat: "porcelain" }),
    k.box("Basin", { at: [0, 0, bowlZ], size: [width, depth, BOWL_HEIGHT], mat: "porcelain", top: [{ type: "recess", inset: BOWL_WALL, depth: BOWL_HEIGHT - BOWL_FLOOR, floor: "porcelain", drain: DRAIN_RADIUS }] }),
    faucet(k, { at: [0, depth / 2 - FAUCET_FROM_BACK, rimHeight], reach: FAUCET_REACH }),
  ];
});
