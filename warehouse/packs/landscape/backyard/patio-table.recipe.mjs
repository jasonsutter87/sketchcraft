import { SHAPE_PARAM, assemble } from "../../../kit/model.mjs";

export const meta = {
  id: "patio-table",
  name: "Patio table",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "patio", "table", "dining", "outdoor", "furniture"],
  description: "An outdoor dining table: a cedar slab top on four black iron legs, rectangular or round. 1.5 x 0.9 m and 74 cm tall by default (seats six); for a round one the width is the diameter.",
  params: {
    width: { default: 1.5, min: 0.6, max: 2.4, unit: "m" },
    depth: { default: 0.9, min: 0.6, max: 1.2, unit: "m" },
    height: { default: 0.74, min: 0.45, max: 0.8, unit: "m" },
    shape: SHAPE_PARAM,
  },
  size: (p) => [p.width, p.shape === "round" ? p.width : p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a patio table", "a 1.5 m outdoor dining table for six", "a backyard table with iron legs"] },
  round: { params: { shape: "round", width: 1.1 }, requests: ["a round patio table, 1.1 m across", "a circular outdoor table for four"] },
  long: { params: { width: 2.1, depth: 1 }, requests: ["a long 2.1 m patio dining table", "a big outdoor table for eight"] },
  bistro: { params: { shape: "round", width: 0.65, height: 0.72 }, requests: ["a small round bistro table, 65 cm", "a little balcony table for two"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, shape }) => [
  k.table("Table", { at: [0, 0, 0], size: [width, depth, height], top: 0.04, leg: 0.05, inset: 0.06, round: shape === "round", mat: "cedar", legMat: "castIron" }),
]);
