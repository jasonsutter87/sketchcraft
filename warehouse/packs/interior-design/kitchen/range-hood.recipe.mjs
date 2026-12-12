import { assemble } from "../../../kit/model.mjs";

const DEPTH = 0.5;
const CANOPY = { height: 0.3, topDepth: 0.3 };
const CHIMNEY = { width: 0.35, depth: 0.28 };
const FILTER = { inset: 0.05, thickness: 0.01 };
const DEFAULT_CEILING = 2.44;

export const meta = {
  id: "range-hood",
  name: "Range hood",
  category: "Interior design",
  pack: "Kitchen",
  tags: ["kitchen", "range hood", "extractor", "vent", "stainless", "fixture"],
  description: "A wall-mounted stainless range hood: a sloped canopy with a dark filter underneath and a chimney up to the ceiling. 76 cm wide and 50 cm deep, hung with its underside 1.67 m up (76 cm above a 91 cm cooktop) under a 2.44 m ceiling by default. The back is flat against the wall plane (y = 0) and it faces the room (-Y).",
  params: {
    width: { default: 0.76, min: 0.6, max: 1.2, unit: "m" },
    bottom: { default: 1.67, min: 1.4, max: 1.9, unit: "m" },
    ceiling: { default: DEFAULT_CEILING, min: 2.2, max: 3, unit: "m" },
  },
  size: (p) => [p.width, DEPTH, p.ceiling - p.bottom],
};

export const variants = {
  default: { params: {}, requests: ["a range hood", "a 76 cm stainless steel kitchen hood with a chimney", "an extractor hood over the stove"] },
  wide: { params: { width: 0.91 }, requests: ["a wide 90 cm range hood", "a big stainless hood for a pro range"] },
  "low-ceiling": { params: { ceiling: 2.3, bottom: 1.6 }, requests: ["a range hood for a low ceiling, 2.3 m", "a short chimney kitchen hood"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, bottom, ceiling }) => {
  const canopyBase = bottom + FILTER.thickness, canopyTop = canopyBase + CANOPY.height, canopy = (y, z) => [-W / 2, y, z];
  return [
    k.extrude("Canopy", { points: [canopy(0, canopyBase), canopy(-DEPTH, canopyBase), canopy(-CHIMNEY.depth, canopyTop), canopy(0, canopyTop)], dist: W, toward: [1, 0, 0], mat: "stainless" }),
    k.box("Filter", { at: [0, -(DEPTH + FILTER.inset) / 2, bottom], size: [W - 2 * FILTER.inset, DEPTH - FILTER.inset, FILTER.thickness], mat: "black" }),
    k.box("Chimney", { at: [0, -CHIMNEY.depth / 2, canopyTop], size: [CHIMNEY.width, CHIMNEY.depth, ceiling - canopyTop], mat: "stainless" }),
  ];
});
