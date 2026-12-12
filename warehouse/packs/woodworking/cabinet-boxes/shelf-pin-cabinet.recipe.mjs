import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";

const DEPTH = 0.3;

export const meta = {
  id: "shelf-pin-cabinet",
  name: "Shelf with shelf pins",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "shelf", "shelf pins", "adjustable shelves", "32mm", "carcass"],
  description: "An open plywood bookcase box with the 32 mm shelf-pin holes shown as brass pegs up both sides, and shelves resting on them. 80 cm wide, 30 cm deep and 1.2 m tall by default; the shelves slide to any peg.",
  params: {
    width: { default: 0.8, min: 0.4, max: 1.2, unit: "m" },
    height: { default: 1.2, min: 0.6, max: 2, unit: "m" },
    shelves: { default: 3, min: 1, max: 6, unit: "count" },
  },
  size: (p) => [p.width, DEPTH, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a shelf with shelf pins", "an adjustable shelf unit with a 32 mm pin row", "a 1.2 m plywood bookcase box with shelf pegs"] },
  tall: { params: { width: 0.6, height: 1.8, shelves: 5 }, requests: ["a tall 1.8 m adjustable shelf box", "a narrow pegged bookcase carcass with five shelves"] },
  low: { params: { width: 1.1, height: 0.7, shelves: 1 }, requests: ["a low 1.1 m shelf box with pins", "a wide short adjustable shelf unit"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, shelves }) => [
  caseBox(k, { at: [0, 0, 0], w: width, d: DEPTH, h: height, top: "panel", shelves, pins: true }),
]);
