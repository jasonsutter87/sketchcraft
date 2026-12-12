import { SHAPE_PARAM, assemble } from "../../../kit/model.mjs";

const TOP_THICKNESS = 0.04;
const LEG = 0.04;
const SHELF = { z: 0.12, t: 0.02 };

export const meta = {
  id: "coffee-table",
  name: "Coffee table",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "table", "coffee table", "furniture", "walnut"],
  description: "A low walnut coffee table on four iron legs, rectangular or round, with a lower shelf. 1.2 x 0.6 m and 45 cm tall by default; for a round one the width is the diameter.",
  params: {
    width: { default: 1.2, min: 0.5, max: 1.6, unit: "m" },
    depth: { default: 0.6, min: 0.4, max: 0.9, unit: "m" },
    height: { default: 0.45, min: 0.3, max: 0.55, unit: "m" },
    shape: SHAPE_PARAM,
    shelf: { default: 1, options: [0, 1] },
  },
  size: (p) => [p.width, p.shape === "round" ? p.width : p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a coffee table", "a 1.2 m walnut coffee table with a shelf", "a low living room table"] },
  small: { params: { width: 0.9, depth: 0.5, height: 0.42 }, requests: ["a small 90 cm coffee table", "a compact coffee table for a small living room"] },
  round: { params: { shape: "round", width: 0.9, height: 0.4 }, requests: ["a round coffee table, 90 cm across", "a circular walnut coffee table"] },
  large: { params: { width: 1.4, depth: 0.75 }, requests: ["a large 1.4 m coffee table", "a big rectangular coffee table with a lower shelf"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, shape, shelf }) => [
  k.table("Table", { at: [0, 0, 0], size: [width, depth, height], top: TOP_THICKNESS, leg: LEG, round: shape === "round", mat: "walnut", legMat: "castIron", shelf: shelf ? SHELF : undefined }),
]);
