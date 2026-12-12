import { assemble } from "../../../kit/model.mjs";
import { BASE_LAYOUT_PARAM, baseCabinet } from "../../../kit/fixtures.mjs";
import { BASE_CABINET_DEPTH, COUNTER_HEIGHT, COUNTER_OVERHANG } from "../../../kit/dimensions.mjs";

export const meta = {
  id: "base-cabinet",
  name: "Base cabinet",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "cabinet", "base cabinet", "counter", "storage", "furniture"],
  description: "A kitchen base cabinet with a stone countertop: white carcass on a toe kick, oak doors or drawers with chrome pulls. 60 cm wide, 60 cm deep (63 cm with the counter overhang) and 91 cm tall by default (the standard counter height).",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    layout: BASE_LAYOUT_PARAM,
  },
  size: (p) => [p.width, BASE_CABINET_DEPTH + COUNTER_OVERHANG, COUNTER_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a kitchen base cabinet", "a 60 cm base cabinet with a door and a counter", "a lower kitchen cabinet, 91 cm high"] },
  wide: { params: { width: 0.9 }, requests: ["a 90 cm wide base cabinet with two doors", "a wide lower kitchen cabinet"] },
  drawers: { params: { layout: "drawers" }, requests: ["a kitchen drawer base with three drawers", "a 60 cm base cabinet with a stack of drawers"] },
};

export const build = (input) => assemble(meta, input, (k, { width, layout }) => baseCabinet(k, { at: [0, 0], w: width, layout }));
