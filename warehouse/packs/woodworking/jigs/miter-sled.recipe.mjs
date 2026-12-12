import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";
import { spanOf, turnPoint } from "../../../kit/shapes.mjs";

const RUNNER = { width: 0.019, height: 0.0095, inset: 0.19 };
const FENCE = { length: 0.3, depth: BOARD.thick, height: BOARD.wide };
const BASE = { width: 0.6, depth: 0.45 };
const APEX_SETBACK = 0.14; // the apex of the fences, this far behind the middle... measured from the base's back edge
const KERF = 0.004;

export const meta = {
  id: "miter-sled",
  name: "Miter sled",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "miter sled", "table saw", "miter", "picture frame", "shop"],
  description: "A table-saw miter sled: a plywood base on two runners with two tall fences set in a V, each leaning the given angle from the blade's line, so every cut is a perfect miter. 45 degrees (square frames) by default; 22.5 for octagons.",
  params: { angle: { default: 45, min: 15, max: 60, unit: "deg" } },
  size: (p) => [BASE.width, BASE.depth, RUNNER.height + BOARD.thin + FENCE.height],
};

export const variants = {
  default: { params: {}, requests: ["a miter sled", "a table saw 45 degree miter sled", "a woodworking picture frame miter sled"] },
  octagon: { params: { angle: 22.5 }, requests: ["a 22.5 degree miter sled for octagons", "a miter sled for eight-sided frames"] },
  hexagon: { params: { angle: 30 }, requests: ["a 30 degree miter sled for hexagons", "a hexagon miter sled for the table saw"] },
};

/** an arm's centre line leaves the apex heading front-and-out at `angle` from the cut line; the box is turned to that heading */
const heading = (side, angle) => (Math.atan2(-Math.cos((angle * Math.PI) / 180), side * Math.sin((angle * Math.PI) / 180)) * 180) / Math.PI;

export const build = (input) => assemble(meta, input, (k, { angle }) => {
  const baseZ = RUNNER.height, deckZ = baseZ + BOARD.thin, apex = [0, BASE.depth / 2 - APEX_SETBACK, deckZ];
  const arms = [-1, 1].map((side) => k.box("Fence", {
    at: [apex[0] + FENCE.length / 2, apex[1], deckZ], size: [FENCE.length, FENCE.depth, FENCE.height], mat: "oak",
    rot: { center: apex, axis: [0, 0, 1], angle: heading(side, angle) },
  }));
  return [
    k.group("Runners", ...[-1, 1].map((s) => k.box("Runner", { at: [s * RUNNER.inset, 0, 0], size: [RUNNER.width, BASE.depth - 0.04, RUNNER.height], mat: "steel" }))),
    k.relief("Base", { at: [0, 0, baseZ], size: [BASE.width, BASE.depth, BOARD.thin], face: "top", mat: "birchPly", cuts: [{ u: [(BASE.width - KERF) / 2, (BASE.width + KERF) / 2], v: [0, BASE.depth - APEX_SETBACK], depth: BOARD.thin }] }),
    k.group("Fences", ...arms),
  ];
});
