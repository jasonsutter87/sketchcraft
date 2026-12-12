import { SHAPE_PARAM, assemble } from "../../../kit/model.mjs";
import { UPHOLSTERY_PARAM } from "../../../kit/fixtures.mjs";
import { SEAT_HEIGHT } from "../../../kit/dimensions.mjs";

const LEG = { radius: 0.025, height: 0.08, inset: 0.07 };
const CUSHION_RISE = 0.025;

export const meta = {
  id: "ottoman",
  name: "Ottoman",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "ottoman", "footstool", "pouf", "seating", "upholstered", "furniture"],
  description: "An upholstered ottoman or footstool on four short wooden legs, square, long or round. 80 cm square and 43 cm tall (the height of a sofa seat) by default; for a round one the width is the diameter.",
  params: {
    width: { default: 0.8, min: 0.4, max: 1.6, unit: "m" },
    depth: { default: 0.8, min: 0.4, max: 1.2, unit: "m" },
    height: { default: SEAT_HEIGHT, min: 0.3, max: 0.55, unit: "m" },
    shape: SHAPE_PARAM,
    upholstery: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width, p.shape === "round" ? p.width : p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["an ottoman", "a square footstool, 80 cm", "an upholstered ottoman on wooden legs"] },
  round: { params: { shape: "round", width: 0.6, height: 0.4 }, requests: ["a round pouf, 60 cm", "a circular ottoman"] },
  bench: { params: { width: 1.3, depth: 0.5, upholstery: "leather" }, requests: ["a long leather ottoman, 1.3 m", "a rectangular coffee table ottoman"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth, height, shape, upholstery }) => {
  const D = shape === "round" ? W : depth, seatH = height - LEG.height - CUSHION_RISE;
  const legs = shape === "round"
    ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => [sx * (W / 2 - LEG.inset) * Math.SQRT1_2, sy * (W / 2 - LEG.inset) * Math.SQRT1_2])
    : [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => [sx * (W / 2 - LEG.inset), sy * (D / 2 - LEG.inset)]);
  return [
    k.legs("Legs", { positions: legs, h: LEG.height, size: 2 * LEG.radius, round: true, mat: "walnut" }),
    shape === "round"
      ? k.cyl("Cushion", { at: [0, 0, LEG.height], r: W / 2, h: height - LEG.height, mat: upholstery })
      : k.cushion("Cushion", { at: [0, 0, LEG.height], size: [W, D, seatH], mat: upholstery, rise: CUSHION_RISE }),
  ];
});
