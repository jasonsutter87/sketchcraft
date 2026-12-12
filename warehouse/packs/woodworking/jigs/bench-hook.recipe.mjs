import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const CLEAT = { depth: BOARD.thick, hook: 0.025, stop: 0.03 }; // the hook hangs this far below the board; the stop stands this high above it

export const meta = {
  id: "bench-hook",
  name: "Bench hook",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "bench hook", "hand saw", "workholding", "shop"],
  description: "A bench hook: a board with a cleat under the front edge that hooks over the workbench and a cleat on top at the back that the work is held against while you saw it. 30 x 25 cm by default.",
  params: {
    width: { default: 0.3, min: 0.15, max: 0.5, unit: "m" },
    depth: { default: 0.25, min: 0.15, max: 0.4, unit: "m" },
  },
  size: (p) => [p.width, p.depth, CLEAT.hook + BOARD.thin + CLEAT.stop],
};

export const variants = {
  default: { params: {}, requests: ["a bench hook", "a woodworking bench hook, 30 cm", "a hand saw bench hook for the workbench"] },
  large: { params: { width: 0.42, depth: 0.3 }, requests: ["a large bench hook, 42 cm", "a big bench hook for wide boards"] },
  small: { params: { width: 0.2, depth: 0.18 }, requests: ["a small bench hook, 20 cm", "a mini bench hook for small stock"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth }) => [
  k.box("Hook cleat", { at: [0, -depth / 2 + CLEAT.depth / 2, 0], size: [width, CLEAT.depth, CLEAT.hook], mat: "oak" }),
  k.box("Board", { at: [0, 0, CLEAT.hook], size: [width, depth, BOARD.thin], mat: "pine" }),
  k.box("Stop cleat", { at: [0, depth / 2 - CLEAT.depth / 2, CLEAT.hook + BOARD.thin], size: [width, CLEAT.depth, CLEAT.stop], mat: "oak" }),
]);
