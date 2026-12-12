import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { BASE_CABINET_DEPTH, TALL_BOX_HEIGHT, TOE_KICK } from "../../../kit/dimensions.mjs";

const BOX_DEPTH = BASE_CABINET_DEPTH - 0.016;

export const meta = {
  id: "tall-pantry-box",
  name: "Tall pantry box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "pantry", "tall cabinet", "carcass", "plywood"],
  description: "A tall plywood pantry or utility cabinet box: 84 in (2.13 m) of 3/4 in sides on a toe kick with a top panel, a 1/4 in back and four shelves. 60 cm wide and 58 cm deep by default.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    shelves: { default: 4, min: 1, max: 7, unit: "count" },
  },
  size: (p) => [p.width, BOX_DEPTH, TALL_BOX_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a tall pantry cabinet box", "an 84 inch plywood pantry carcass", "a tall utility cabinet box with four shelves"] },
  wide: { params: { width: 0.9, shelves: 5 }, requests: ["a wide 90 cm pantry box with five shelves", "a 36 inch tall plywood cabinet box"] },
  slim: { params: { width: 0.3, shelves: 6 }, requests: ["a slim 30 cm broom closet box", "a narrow tall plywood cabinet carcass"] },
};

export const build = (input) => assemble(meta, input, (k, { width, shelves }) => [
  caseBox(k, { at: [0, 0, 0], w: width, d: BOX_DEPTH, h: TALL_BOX_HEIGHT, toe: TOE_KICK, top: "panel", shelves }),
]);
