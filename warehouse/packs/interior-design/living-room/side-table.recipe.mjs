import { SHAPE_PARAM, assemble } from "../../../kit/model.mjs";

export const meta = {
  id: "side-table",
  name: "Side table",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "table", "side table", "end table", "furniture", "oak"],
  description: "A small oak side table on four iron legs, square or round, to stand beside a sofa. 45 cm square and 55 cm tall by default; for a round one the width is the diameter.",
  params: {
    width: { default: 0.45, min: 0.3, max: 0.7, unit: "m" },
    height: { default: 0.55, min: 0.4, max: 0.75, unit: "m" },
    shape: SHAPE_PARAM,
  },
  size: (p) => [p.width, p.width, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a side table", "a small 45 cm end table beside the sofa", "a square oak side table"] },
  tall: { params: { width: 0.4, height: 0.7 }, requests: ["a tall narrow side table, 70 cm", "a slim accent table next to a chair"] },
  round: { params: { shape: "round", width: 0.5 }, requests: ["a round side table, 50 cm across", "a small circular end table"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, shape }) => [
  k.table("Table", { at: [0, 0, 0], size: [width, width, height], top: 0.03, leg: 0.035, inset: 0.03, round: shape === "round", mat: "oak", legMat: "castIron" }),
]);
