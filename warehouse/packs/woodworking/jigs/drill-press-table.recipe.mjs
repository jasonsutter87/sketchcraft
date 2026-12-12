import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const CLEAT = { width: 0.038, height: BOARD.thin, inset: 0.05 }; // the battens under the table that locate it on the drill press
const FENCE = { depth: BOARD.thick, height: 0.07 };
const INSERT = { size: 0.1, thickness: 0.006 }; // the sacrificial square the bit drills into
const STOP = [0.05, 0.03, 0.03];

export const meta = {
  id: "drill-press-table",
  name: "Drill press table with fence",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "drill press", "auxiliary table", "fence", "shop"],
  description: "An auxiliary drill-press table: a plywood top with a replaceable insert under the bit, a hardwood fence with a stop block and two battens that locate it on the cast-iron table. 60 x 40 cm by default.",
  params: {
    width: { default: 0.6, min: 0.3, max: 1, unit: "m" },
    depth: { default: 0.4, min: 0.25, max: 0.6, unit: "m" },
  },
  size: (p) => [p.width, p.depth, CLEAT.height + BOARD.thin + FENCE.height],
};

export const variants = {
  default: { params: {}, requests: ["a drill press table with a fence", "an auxiliary drill press table, 60 x 40 cm", "a shop-made drill press table"] },
  large: { params: { width: 0.9, depth: 0.5 }, requests: ["a large drill press table with fence, 90 cm", "a big auxiliary drill table"] },
  small: { params: { width: 0.45, depth: 0.3 }, requests: ["a small drill press table, 45 cm", "a compact drill press table with a fence"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth }) => {
  const topZ = CLEAT.height, deckZ = topZ + BOARD.thin, hole = (INSERT.size) / 2;
  const frontCut = { u: [width / 2 - hole, width / 2 + hole], v: [depth * 0.4 - hole, depth * 0.4 + hole], depth: BOARD.thin };
  return [
    k.group("Battens", ...[-1, 1].map((s) => k.box("Batten", { at: [0, s * (depth / 2 - CLEAT.inset), 0], size: [width - 0.1, CLEAT.width, CLEAT.height], mat: "pine" }))),
    k.relief("Top", { at: [0, 0, topZ], size: [width, depth, BOARD.thin], face: "top", mat: "birchPly", cuts: [frontCut] }),
    k.box("Insert", { at: [0, -depth / 2 + depth * 0.4, topZ + BOARD.thin - INSERT.thickness], size: [INSERT.size, INSERT.size, INSERT.thickness], mat: "hardboard" }),
    k.box("Fence", { at: [0, depth / 2 - FENCE.depth / 2 - 0.02, deckZ], size: [width, FENCE.depth, FENCE.height], mat: "oak" }),
    k.box("Stop block", { at: [-width / 2 + 0.12, depth / 2 - 0.02 - FENCE.depth - STOP[1] / 2, deckZ], size: STOP, mat: "pine" }),
  ];
});
