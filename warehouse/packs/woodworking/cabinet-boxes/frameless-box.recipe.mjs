import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { BASE_BOX_HEIGHT, TOE_KICK } from "../../../kit/dimensions.mjs";

const BOX_DEPTH = 0.56; // 32 mm system: a 56 cm box takes a 2 cm door to reach 58 cm

export const meta = {
  id: "frameless-box",
  name: "Frameless (Euro) box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "frameless", "euro", "32mm", "carcass"],
  description: "A frameless (European style) cabinet box: full-overlay 3/4 in sides with no face frame, stood on four adjustable feet behind a 10 cm plinth, with a top stretcher pair and a shelf. 60 cm wide, 56 cm deep and 87.6 cm tall by default.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    shelves: { default: 1, min: 0, max: 3, unit: "count" },
  },
  size: (p) => [p.width, BOX_DEPTH, BASE_BOX_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a frameless cabinet box", "a Euro style 60 cm cabinet carcass on adjustable feet", "a frameless base cabinet box with a shelf"] },
  narrow: { params: { width: 0.4, shelves: 0 }, requests: ["a narrow 40 cm frameless box", "a 40 cm Euro cabinet carcass with no shelf"] },
  wide: { params: { width: 0.8, shelves: 2 }, requests: ["an 80 cm frameless box with two shelves", "a wide Euro style cabinet carcass"] },
};

export const build = (input) => assemble(meta, input, (k, { width, shelves }) => [
  caseBox(k, { at: [0, 0, 0], w: width, d: BOX_DEPTH, h: BASE_BOX_HEIGHT, toe: TOE_KICK, feet: true, shelves }),
]);
