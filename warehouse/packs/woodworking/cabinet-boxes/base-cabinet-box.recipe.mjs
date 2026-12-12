import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { BASE_BOX_HEIGHT, BASE_CABINET_DEPTH, TOE_KICK } from "../../../kit/dimensions.mjs";

const BOX_DEPTH = BASE_CABINET_DEPTH - 0.016; // the doors take the rest of the 60 cm

export const meta = {
  id: "base-cabinet-box",
  name: "Base cabinet box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "base cabinet", "carcass", "plywood", "kitchen"],
  description: "A plywood base cabinet box before its doors: two 3/4 in sides, a bottom, a 1/4 in back, two top stretchers, a toe kick and a shelf. 34.5 in (87.6 cm) tall so a 1.5 in top reaches the 91 cm counter. 60 cm wide by default.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    shelves: { default: 1, min: 0, max: 3, unit: "count" },
  },
  size: (p) => [p.width, BOX_DEPTH, BASE_BOX_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a base cabinet box", "a 60 cm plywood base cabinet carcass", "a kitchen base cabinet box with one shelf"] },
  narrow: { params: { width: 0.3, shelves: 0 }, requests: ["a 30 cm base cabinet box", "a narrow plywood base cabinet carcass"] },
  wide: { params: { width: 0.9, shelves: 2 }, requests: ["a wide 90 cm base cabinet box with two shelves", "a 36 inch plywood base cabinet box"] },
};

export const build = (input) => assemble(meta, input, (k, { width, shelves }) => [
  caseBox(k, { at: [0, 0, 0], w: width, d: BOX_DEPTH, h: BASE_BOX_HEIGHT, toe: TOE_KICK, shelves }),
]);
