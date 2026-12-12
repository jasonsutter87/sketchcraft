import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { WALL_BOX_DEPTH, WALL_BOX_HEIGHT } from "../../../kit/dimensions.mjs";

export const meta = {
  id: "wall-cabinet-box",
  name: "Wall cabinet box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "wall cabinet", "upper cabinet", "carcass", "plywood"],
  description: "A plywood wall cabinet box: a top and a bottom panel between two 3/4 in sides, a 1/4 in back and two shelves. 12 in (30.5 cm) deep and 30 in (76 cm) tall by default, hung at the back (y = 0 is the wall) with its bottom 1.37 m up.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    height: { default: WALL_BOX_HEIGHT, min: 0.35, max: 1.07, unit: "m" },
    shelves: { default: 2, min: 0, max: 3, unit: "count" },
  },
  size: (p) => [p.width, WALL_BOX_DEPTH, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a wall cabinet box", "a 60 cm plywood upper cabinet carcass", "an upper kitchen cabinet box with two shelves"] },
  tall: { params: { width: 0.75, height: 0.915 }, requests: ["a 36 inch tall wall cabinet box", "a tall upper cabinet carcass, 75 cm wide"] },
  short: { params: { width: 0.9, height: 0.45, shelves: 1 }, requests: ["a short 90 cm wall cabinet box over a fridge", "a low upper cabinet box with one shelf"] },
};

const HANG_HEIGHT = 1.37;
export const build = (input) => assemble(meta, input, (k, { width, height, shelves }) => [
  caseBox(k, { at: [0, -WALL_BOX_DEPTH / 2, HANG_HEIGHT], w: width, d: WALL_BOX_DEPTH, h: height, top: "panel", shelves }),
]);
