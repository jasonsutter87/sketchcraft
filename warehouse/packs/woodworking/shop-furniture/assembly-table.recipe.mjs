import { assemble } from "../../../kit/model.mjs";
import { dogHoles, legFrame } from "../../../kit/fixtures.mjs";
import { WORKBENCH_HEIGHT } from "../../../kit/dimensions.mjs";

const TOP_THICKNESS = 0.05;
const OVERHANG = 0.04;
const LEG = 0.09;
const APRON = { height: 0.1, thickness: 0.04 };
const RAIL = { height: 0.05, thickness: 0.04 };
const RAIL_HEIGHT = 0.2;
const SHELF_THICKNESS = 0.019;
const HOLE_ROW_SETBACK = 0.1; // from each long edge
const HOLE_END_MARGIN = 0.15;

export const meta = {
  id: "assembly-table",
  name: "Assembly table",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "assembly table", "worktable", "dog holes", "shop", "table"],
  description: "A big flat assembly table: a 5 cm plywood top with two rows of 20 mm dog holes on a pine leg frame with aprons, lower rails and a plywood shelf. 1.8 m x 90 cm and 91 cm tall by default; the sheet size takes a full 4 x 8 ft panel.",
  params: {
    width: { default: 1.8, min: 1, max: 2.6, unit: "m" },
    depth: { default: 0.9, min: 0.6, max: 1.3, unit: "m" },
  },
  size: (p) => [p.width, p.depth, WORKBENCH_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["an assembly table", "a 1.8 m shop assembly table with dog holes", "a flat plywood worktable on a pine frame"] },
  sheet: { params: { width: 2.44, depth: 1.22 }, requests: ["a 4 x 8 foot assembly table", "a full sheet assembly table"] },
  small: { params: { width: 1.2, depth: 0.7 }, requests: ["a small 1.2 m assembly table", "a compact shop worktable"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D }) => {
  const frameW = W - 2 * OVERHANG, frameD = D - 2 * OVERHANG, topZ = WORKBENCH_HEIGHT - TOP_THICKNESS;
  const rowY = (s) => s * (D / 2 - HOLE_ROW_SETBACK), span = { x0: -W / 2 + HOLE_END_MARGIN, x1: W / 2 - HOLE_END_MARGIN };
  return [
    legFrame(k, { at: [0, 0, 0], w: frameW, d: frameD, h: topZ, leg: LEG, apron: APRON, rail: RAIL, railZ: RAIL_HEIGHT, mat: "pine" }),
    k.box("Shelf", { at: [0, 0, RAIL_HEIGHT + RAIL.height], size: [frameW - 2 * LEG, frameD - 2 * LEG, SHELF_THICKNESS], mat: "birchPly" }),
    k.box("Top", { at: [0, 0, topZ], size: [W, D, TOP_THICKNESS], mat: "birchPly", top: [-1, 1].flatMap((s) => dogHoles({ ...span, y: rowY(s) })) }),
  ];
});
