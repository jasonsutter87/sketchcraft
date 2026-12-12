import { assemble } from "../../../kit/model.mjs";
import { BASE_LAYOUT_PARAM, baseCabinet } from "../../../kit/fixtures.mjs";
import { BASE_CABINET_DEPTH, COUNTER_HEIGHT, COUNTER_OVERHANG, COUNTER_THICKNESS } from "../../../kit/dimensions.mjs";

const SUPPORT = { size: 0.06, inset: 0.04 };

export const meta = {
  id: "kitchen-island",
  name: "Kitchen island",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "island", "counter", "cabinet", "furniture", "seating"],
  description: "A kitchen island: base cabinets with doors or drawers on the front, a stone countertop that runs out past the back as a breakfast bar with two posts under it. 1.8 m long, 1.2 m deep and 91 cm tall by default.",
  params: {
    length: { default: 1.8, min: 1.2, max: 3, unit: "m" },
    depth: { default: 1.2, min: 0.9, max: 1.5, unit: "m" },
    layout: BASE_LAYOUT_PARAM,
  },
  size: (p) => [p.length, p.depth, COUNTER_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a kitchen island", "a 1.8 m kitchen island with a breakfast bar", "an island with cabinets and a stone top"] },
  small: { params: { length: 1.2, depth: 1 }, requests: ["a small 1.2 m kitchen island", "a compact island for a small kitchen"] },
  long: { params: { length: 2.6, layout: "drawer-doors" }, requests: ["a long 2.6 m island with drawers", "a big kitchen island with doors and drawers"] },
};

export const build = (input) => assemble(meta, input, (k, { length, depth, layout }) => {
  const overhangBack = depth - BASE_CABINET_DEPTH - COUNTER_OVERHANG; // the bar side: the counter past the back of the cabinets
  const cabinetY = (COUNTER_OVERHANG - overhangBack) / 2; // centres the whole island on the origin
  const postY = depth / 2 - SUPPORT.size / 2 - SUPPORT.inset;
  return [
    ...baseCabinet(k, { at: [0, cabinetY], w: length, layout, overhangBack }),
    k.legs("Bar posts", { positions: [-1, 1].map((side) => [side * (length / 2 - SUPPORT.size / 2 - SUPPORT.inset), postY]), h: COUNTER_HEIGHT - COUNTER_THICKNESS, size: SUPPORT.size, mat: "oak" }),
  ];
});
