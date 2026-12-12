import { assemble } from "../../../kit/model.mjs";
import { cabinet } from "../../../kit/fixtures.mjs";
import { UPPER_CABINET_BOTTOM } from "../../../kit/dimensions.mjs";
import { HANDLE_PROTRUSION } from "../../../kit/shapes.mjs";

const DOOR_TARGET_WIDTH = 0.45;

export const meta = {
  id: "upper-cabinet",
  name: "Upper cabinet",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "cabinet", "wall cabinet", "upper cabinet", "storage", "furniture"],
  description: "A kitchen wall cabinet: a white box with oak doors and chrome pulls, hung with its bottom edge 1.37 m up (above a 91 cm counter). The back is flat against the wall plane (y = 0) and it faces the room (-Y). 60 cm wide, 33 cm deep and 76 cm tall by default.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    depth: { default: 0.33, min: 0.25, max: 0.65, unit: "m" },
    height: { default: 0.76, min: 0.3, max: 1.1, unit: "m" },
    bottom: { default: UPPER_CABINET_BOTTOM, min: 1.2, max: 2, unit: "m" },
  },
  size: (p) => [p.width, p.depth + HANDLE_PROTRUSION, p.height],
};

export const variants = {
  default: { params: {}, requests: ["an upper kitchen cabinet", "a 60 cm wall cabinet with a door", "a kitchen cabinet hung above the counter"] },
  wide: { params: { width: 0.9 }, requests: ["a 90 cm wide wall cabinet with two doors", "a wide upper cabinet for the kitchen"] },
  "over-fridge": { params: { width: 0.9, depth: 0.6, height: 0.45, bottom: 1.85 }, requests: ["a cabinet above the refrigerator", "a 90 cm deep over-fridge wall cabinet"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, bottom }) => [
  cabinet(k, { at: [0, -depth / 2, bottom], w: width, d: depth, h: height, toe: 0, rows: [{ type: "doors", share: 1, count: Math.max(1, Math.round(width / DOOR_TARGET_WIDTH)) }] }),
]);
