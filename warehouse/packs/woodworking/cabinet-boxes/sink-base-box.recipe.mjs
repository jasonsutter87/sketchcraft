import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { BASE_BOX_HEIGHT, BASE_CABINET_DEPTH, TOE_KICK } from "../../../kit/dimensions.mjs";

const BOX_DEPTH = BASE_CABINET_DEPTH - 0.016;
const PIPE_CUTOUT = { width: 0.4, height: 0.6 };

export const meta = {
  id: "sink-base-box",
  name: "Sink base box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "sink base", "kitchen", "carcass", "plumbing"],
  description: "A kitchen sink base box: a plywood base cabinet with no shelf, two top stretchers the sink bowl drops between and a big notch in the back for the pipes. 87.6 cm tall. 90 cm (36 in) wide by default.",
  params: { width: { default: 0.9, min: 0.6, max: 1.3, unit: "m" } },
  size: (p) => [p.width, BOX_DEPTH, BASE_BOX_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a sink base box", "a 36 inch kitchen sink base cabinet carcass", "a plywood sink cabinet box with a plumbing cut-out"] },
  small: { params: { width: 0.75 }, requests: ["a 30 inch sink base box", "a 75 cm kitchen sink cabinet carcass"] },
  wide: { params: { width: 1.05 }, requests: ["a wide 42 inch sink base box", "a 1.05 m double bowl sink base carcass"] },
};

export const build = (input) => assemble(meta, input, (k, { width }) => [
  caseBox(k, { at: [0, 0, 0], w: width, d: BOX_DEPTH, h: BASE_BOX_HEIGHT, toe: TOE_KICK, backGap: PIPE_CUTOUT }),
]);
