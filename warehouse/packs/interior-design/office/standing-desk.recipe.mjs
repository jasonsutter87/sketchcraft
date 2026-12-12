import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM } from "../../../kit/fixtures.mjs";

const TOP_THICKNESS = 0.025;
const TOP_DEPTH = 0.7;
const COLUMN = { width: 0.07, depth: 0.09, lowerHeight: 0.55, upperWidth: 0.055, upperDepth: 0.07, inset: 0.15 };
const FOOT = { length: 0.65, width: 0.06, height: 0.04 };
const CROSSBAR = { depth: 0.04, height: 0.06, drop: 0.03 };
const CONTROLLER = { size: [0.1, 0.05, 0.02], fromEdge: 0.1 };

export const meta = {
  id: "standing-desk",
  name: "Standing desk",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "desk", "standing desk", "sit-stand", "adjustable", "workstation"],
  description: "An electric sit-stand desk: a slab top on two telescoping steel columns with T feet, a crossbar and a hand controller on the front edge. 1.4 m x 70 cm; the height is adjustable from 72 cm to 1.2 m and set to 1.1 m by default.",
  params: {
    width: { default: 1.4, min: 1, max: 2, unit: "m" },
    height: { default: 1.1, min: 0.72, max: 1.2, unit: "m" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, TOP_DEPTH, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a standing desk", "a 1.4 m sit-stand desk raised to standing height", "an electric adjustable desk"] },
  sitting: { params: { height: 0.74, wood: "walnut" }, requests: ["a sit-stand desk lowered to sitting height", "an adjustable desk at 74 cm in walnut"] },
  wide: { params: { width: 1.8, height: 1.05, wood: "paintedWhite" }, requests: ["a wide 1.8 m white standing desk", "a large electric standing desk"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, wood }) => {
  const topZ = H - TOP_THICKNESS, colX = W / 2 - COLUMN.inset;
  const column = (side) => k.group("Leg",
    k.box("Foot", { at: [side * colX, 0, 0], size: [FOOT.width, FOOT.length, FOOT.height], mat: "black" }),
    k.box("Lower column", { at: [side * colX, 0, FOOT.height], size: [COLUMN.width, COLUMN.depth, COLUMN.lowerHeight], mat: "steel" }),
    k.box("Upper column", { at: [side * colX, 0, FOOT.height + COLUMN.lowerHeight], size: [COLUMN.upperWidth, COLUMN.upperDepth, topZ - FOOT.height - COLUMN.lowerHeight], mat: "steel" }));
  return [
    k.box("Top", { at: [0, 0, topZ], size: [W, TOP_DEPTH, TOP_THICKNESS], mat: wood }),
    column(-1), column(1),
    k.box("Crossbar", { at: [0, 0, topZ - CROSSBAR.drop - CROSSBAR.height], size: [2 * colX, CROSSBAR.depth, CROSSBAR.height], mat: "steel" }),
    k.box("Controller", { at: [W / 2 - CONTROLLER.fromEdge - CONTROLLER.size[0] / 2, -TOP_DEPTH / 2 + CONTROLLER.size[1] / 2, topZ - CONTROLLER.size[2]], size: CONTROLLER.size, mat: "black" }),
  ];
});
