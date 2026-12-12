import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const BOARDS = { depth: 0.2, ramp: 0.09 }; // the base, and the narrower board the work lies on
const HOOK = { depth: 0.03, hang: 0.02 }; // the cleat under the front edge
const STOP = { depth: 0.09, width: 0.04, height: 0.035 };

export const meta = {
  id: "shooting-board",
  name: "Shooting board",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "shooting board", "hand plane", "miter", "squaring", "shop"],
  description: "A shooting board for trimming end grain with a hand plane: the plane runs on the lower step, the work lies on the raised board against a stop, and a cleat hooks the bench. Square stop by default; a 45 degree stop for miters. 60 cm long.",
  params: {
    length: { default: 0.6, min: 0.4, max: 1, unit: "m" },
    stopAngle: { default: 0, min: 0, max: 45, unit: "deg" },
  },
  size: (p) => [p.length, BOARDS.depth, HOOK.hang + 2 * BOARD.thin + STOP.height],
};

export const variants = {
  default: { params: {}, requests: ["a shooting board", "a hand plane shooting board, 60 cm", "a woodworking shooting board with a square stop"] },
  miter: { params: { stopAngle: 45 }, requests: ["a miter shooting board", "a 45 degree shooting board for picture frames"] },
  long: { params: { length: 0.9 }, requests: ["a long shooting board, 90 cm", "a big shooting board for long stock"] },
};

export const build = (input) => assemble(meta, input, (k, { length, stopAngle }) => {
  const baseZ = HOOK.hang, rampZ = baseZ + BOARD.thin, topZ = rampZ + BOARD.thin;
  const lean = STOP.depth * Math.tan((stopAngle * Math.PI) / 180), x1 = length / 2 - 0.02, x0 = x1 - STOP.width - lean;
  const rampBack = BOARDS.depth / 2, rampFront = rampBack - BOARDS.ramp;
  return [
    k.box("Hook cleat", { at: [0, -BOARDS.depth / 2 + HOOK.depth / 2, 0], size: [length, HOOK.depth, HOOK.hang], mat: "oak" }),
    k.box("Base", { at: [0, 0, baseZ], size: [length, BOARDS.depth, BOARD.thin], mat: "pine" }),
    k.box("Work board", { at: [0, rampBack - BOARDS.ramp / 2, rampZ], size: [length, BOARDS.ramp, BOARD.thin], mat: "oak" }),
    k.plan("Stop", { points: [[x0 + lean, rampFront], [x1, rampFront], [x1, rampBack], [x0, rampBack]], z: topZ, h: STOP.height, mat: "walnut" }),
  ];
});
