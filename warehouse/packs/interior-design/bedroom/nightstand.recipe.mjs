import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, chest, chestSize } from "../../../kit/fixtures.mjs";

const LEG_HEIGHT = 0.12;

export const meta = {
  id: "nightstand",
  name: "Nightstand",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "nightstand", "bedside table", "drawers", "storage", "furniture"],
  description: "A bedside nightstand: a drawer chest on four short legs with a slab top and chrome pulls. 50 cm wide, 40 cm deep and 55 cm tall with two drawers by default. Choose the wood.",
  params: {
    width: { default: 0.5, min: 0.3, max: 0.8, unit: "m" },
    depth: { default: 0.4, min: 0.3, max: 0.5, unit: "m" },
    height: { default: 0.55, min: 0.4, max: 0.7, unit: "m" },
    drawers: { default: 2, min: 1, max: 3, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => chestSize(p.width, p.depth, p.height),
};

export const variants = {
  default: { params: {}, requests: ["a nightstand", "a bedside table with two drawers", "a 50 cm oak nightstand"] },
  slim: { params: { width: 0.4, depth: 0.35, drawers: 1, wood: "paintedWhite" }, requests: ["a slim white bedside table with one drawer", "a small 40 cm nightstand"] },
  wide: { params: { width: 0.65, height: 0.6, drawers: 3, wood: "walnut" }, requests: ["a wide walnut nightstand with three drawers", "a big 65 cm bedside chest"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, drawers, wood }) => chest(k, {
  w: width, d: depth, h: height, legHeight: LEG_HEIGHT, wood, rows: [{ type: "drawers", share: 1, count: drawers }],
}));
