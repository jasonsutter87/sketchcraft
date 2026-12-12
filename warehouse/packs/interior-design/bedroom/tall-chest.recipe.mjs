import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, chest, chestSize } from "../../../kit/fixtures.mjs";

const LEG_HEIGHT = 0.1;

export const meta = {
  id: "tall-chest",
  name: "Tall chest",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "tallboy", "tall chest", "drawers", "storage", "furniture"],
  description: "A tall chest of drawers (a tallboy): a single column of drawers on four short legs with a slab top and chrome pulls. 80 cm wide, 48 cm deep and 1.3 m tall with five drawers by default. Choose the wood.",
  params: {
    width: { default: 0.8, min: 0.5, max: 1.1, unit: "m" },
    depth: { default: 0.48, min: 0.4, max: 0.6, unit: "m" },
    height: { default: 1.3, min: 1, max: 1.7, unit: "m" },
    drawers: { default: 5, min: 3, max: 8, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => chestSize(p.width, p.depth, p.height),
};

export const variants = {
  default: { params: {}, requests: ["a tall chest of drawers", "a five drawer tallboy, 1.3 m", "a tall bedroom dresser"] },
  slim: { params: { width: 0.6, depth: 0.42, height: 1.2, drawers: 4, wood: "paintedWhite" }, requests: ["a slim white four drawer chest", "a narrow 60 cm tall chest of drawers"] },
  tall: { params: { height: 1.55, drawers: 6, wood: "walnut" }, requests: ["a very tall walnut chest with six drawers", "a 1.55 m six drawer tallboy"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, drawers, wood }) => chest(k, {
  w: width, d: depth, h: height, legHeight: LEG_HEIGHT, wood, rows: [{ type: "drawers", share: 1, count: drawers }],
}));
