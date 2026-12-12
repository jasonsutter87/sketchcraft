import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const RUNNER = { width: 0.019, height: 0.0095, inset: 0.19 }; // 3/4 x 3/8 in miter-slot bars, this far each side of the middle
const FENCE = { depth: BOARD.thick, height: BOARD.wide, setback: 0.02 };
const KERF = { width: 0.004, reach: 0.78 }; // the blade's slot, as a share of the sled's depth
const STOP = { width: 0.06, depth: 0.03, height: 0.03 };
const BASE_MATERIAL = "birchPly", FENCE_MATERIAL = "oak";

export const meta = {
  id: "crosscut-sled",
  name: "Crosscut sled",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "crosscut sled", "table saw", "sled", "shop"],
  description: "A table-saw crosscut sled: a plywood base on two runners that ride the miter slots, a tall front and back fence set square, the blade's kerf cut into it, and a stop block. 60 x 45 cm by default.",
  params: {
    width: { default: 0.6, min: 0.4, max: 1.2, unit: "m" },
    depth: { default: 0.45, min: 0.3, max: 0.8, unit: "m" },
  },
  size: (p) => [p.width, p.depth, RUNNER.height + BOARD.thin + FENCE.height],
};

export const variants = {
  default: { params: {}, requests: ["a crosscut sled", "a table saw crosscut sled, 60 cm", "a woodworking sled for the table saw"] },
  panel: { params: { width: 0.9, depth: 0.6 }, requests: ["a big panel crosscut sled, 90 cm", "a large table saw sled for plywood"] },
  small: { params: { width: 0.45, depth: 0.35 }, requests: ["a small crosscut sled, 45 cm", "a compact table saw sled"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth }) => {
  const baseZ = RUNNER.height, deckZ = baseZ + BOARD.thin, kerfX = (width - KERF.width) / 2;
  const frontY = -depth / 2 + FENCE.setback + FENCE.depth / 2, backY = depth / 2 - FENCE.setback - FENCE.depth / 2;
  return [
    k.group("Runners", ...[-1, 1].map((s) => k.box("Runner", { at: [s * RUNNER.inset, 0, 0], size: [RUNNER.width, depth - 2 * FENCE.setback, RUNNER.height], mat: "steel" }))),
    k.relief("Base", { at: [0, 0, baseZ], size: [width, depth, BOARD.thin], face: "top", mat: BASE_MATERIAL, cuts: [{ u: [kerfX, kerfX + KERF.width], v: [0, KERF.reach * depth], depth: BOARD.thin }] }),
    k.relief("Front fence", { at: [0, frontY, deckZ], size: [width, FENCE.depth, FENCE.height], face: "front", mat: FENCE_MATERIAL, cuts: [{ u: [kerfX, kerfX + KERF.width], v: [0, FENCE.height], depth: FENCE.depth }] }),
    k.box("Back fence", { at: [0, backY, deckZ], size: [width, FENCE.depth, FENCE.height], mat: FENCE_MATERIAL }),
    k.box("Stop block", { at: [-width / 2 + 0.1, frontY + FENCE.depth / 2 + STOP.depth / 2, deckZ], size: [STOP.width, STOP.depth, STOP.height], mat: "pine" }),
  ];
});
