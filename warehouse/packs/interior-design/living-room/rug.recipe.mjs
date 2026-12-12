import { SHAPE_PARAM, assemble } from "../../../kit/model.mjs";

const THICKNESS = 0.012;
const BORDER = { inset: 0.08, depth: 0.004 };

export const meta = {
  id: "rug",
  name: "Rug",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "rug", "carpet", "floor", "decor", "textile"],
  description: "A flat woven area rug, rectangular or round, with a cream border around a sage field. 2 x 3 m (a 6 x 9 ft rug) and 1.2 cm thick by default; for a round one the width is the diameter.",
  params: {
    width: { default: 2, min: 0.6, max: 4, unit: "m" },
    depth: { default: 3, min: 0.6, max: 5, unit: "m" },
    shape: SHAPE_PARAM,
  },
  size: (p) => [p.width, p.shape === "round" ? p.width : p.depth, THICKNESS],
};

export const variants = {
  default: { params: {}, requests: ["a rug", "a 2 by 3 m area rug", "a living room rug with a cream border"] },
  small: { params: { width: 1.6, depth: 2.3 }, requests: ["a small 5 by 8 foot rug", "a 1.6 x 2.3 m area rug"] },
  large: { params: { width: 2.7, depth: 3.7 }, requests: ["a large 9 by 12 foot rug", "a big 2.7 x 3.7 m living room rug"] },
  round: { params: { shape: "round", width: 1.8 }, requests: ["a round rug, 1.8 m across", "a circular area rug"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, shape }) => {
  const border = [{ type: "recess", ...BORDER, floor: "sage" }];
  return [shape === "round"
    ? k.cyl("Rug", { at: [0, 0, 0], r: width / 2, h: THICKNESS, mat: "linen", top: border })
    : k.box("Rug", { at: [0, 0, 0], size: [width, depth, THICKNESS], mat: "linen", top: border })];
});
