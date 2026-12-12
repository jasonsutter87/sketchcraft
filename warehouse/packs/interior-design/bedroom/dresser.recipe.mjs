import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, chest, chestSize } from "../../../kit/fixtures.mjs";

const LEG_HEIGHT = 0.1;
const COLUMN_WIDTH = 0.65;

export const meta = {
  id: "dresser",
  name: "Dresser",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "dresser", "chest of drawers", "drawers", "storage", "furniture"],
  description: "A bedroom dresser: a wide chest of drawers in rows and columns on four short legs, with a slab top and chrome pulls. 1.5 m wide, 48 cm deep and 85 cm tall with six drawers (three rows of two) by default. Choose the wood.",
  params: {
    width: { default: 1.5, min: 0.8, max: 2.2, unit: "m" },
    depth: { default: 0.48, min: 0.4, max: 0.6, unit: "m" },
    height: { default: 0.85, min: 0.65, max: 1.1, unit: "m" },
    rows: { default: 3, min: 2, max: 5, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => chestSize(p.width, p.depth, p.height),
};

export const variants = {
  default: { params: {}, requests: ["a dresser", "a six drawer dresser, 1.5 m wide", "a bedroom chest of drawers"] },
  narrow: { params: { width: 0.9, rows: 4, wood: "paintedWhite" }, requests: ["a narrow white dresser with four drawers", "a 90 cm four drawer chest"] },
  wide: { params: { width: 2, rows: 3, wood: "walnut" }, requests: ["a wide 2 m walnut dresser with nine drawers", "a long triple dresser"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, rows, wood }) => chest(k, {
  w: width, d: depth, h: height, legHeight: LEG_HEIGHT, wood, rows: [{ type: "drawers", share: 1, count: rows, columns: Math.max(1, Math.floor(width / COLUMN_WIDTH)) }],
}));
