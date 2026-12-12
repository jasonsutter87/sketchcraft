import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { VANITY_BOX_DEPTH, VANITY_BOX_HEIGHT, TOE_KICK } from "../../../kit/dimensions.mjs";

const PLUMBING_GAP = { width: 0.3, height: 0.5 };

export const meta = {
  id: "vanity-box",
  name: "Vanity box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "vanity", "bathroom", "carcass", "plumbing"],
  description: "A bathroom vanity box: 21 in (53 cm) deep and 31.5 in (80 cm) tall on a toe kick, with a notch cut out of the back for the supply and drain pipes. 76 cm wide by default.",
  params: { width: { default: 0.76, min: 0.45, max: 1.8, unit: "m" } },
  size: (p) => [p.width, VANITY_BOX_DEPTH, VANITY_BOX_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a vanity box", "a 30 inch bathroom vanity carcass with a plumbing cut-out", "a plywood vanity cabinet box"] },
  small: { params: { width: 0.5 }, requests: ["a small 50 cm powder room vanity box", "a compact vanity carcass"] },
  double: { params: { width: 1.5 }, requests: ["a 1.5 m double vanity box that stays open for the drawer stack", "a wide plywood vanity carcass"] },
};

export const build = (input) => assemble(meta, input, (k, { width }) => [
  caseBox(k, { at: [0, 0, 0], w: width, d: VANITY_BOX_DEPTH, h: VANITY_BOX_HEIGHT, toe: TOE_KICK, backGap: PLUMBING_GAP }),
]);
