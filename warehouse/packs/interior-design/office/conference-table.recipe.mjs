import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM } from "../../../kit/fixtures.mjs";
import { DESK_HEIGHT } from "../../../kit/dimensions.mjs";

const TOP_THICKNESS = 0.04;
const BASE = { thickness: 0.06, depth: 0.7, footWidth: 0.12, footHeight: 0.04, fromEnd: 0.4, maxSpan: 1.8 }; // one more pedestal for each `maxSpan` of length
const MODULE = { size: [0.14, 0.1], thickness: 0.006, spacing: 0.7 };

export const meta = {
  id: "conference-table",
  name: "Conference table",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "conference table", "meeting table", "boardroom", "table", "furniture"],
  description: "A meeting room table: a thick slab top on solid slab pedestals with floor rails, and flip-up power modules set into the top along the middle. 2.4 m x 1.1 m and 75 cm tall by default; longer tables gain a middle pedestal. Choose the wood.",
  params: {
    width: { default: 2.4, min: 1.4, max: 4, unit: "m" },
    depth: { default: 1.1, min: 0.8, max: 1.5, unit: "m" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, p.depth, DESK_HEIGHT + MODULE.thickness],
};

export const variants = {
  default: { params: {}, requests: ["a conference table", "a 2.4 m meeting table for eight", "an oak boardroom table with power modules"] },
  small: { params: { width: 1.6, depth: 0.9, wood: "paintedWhite" }, requests: ["a small 1.6 m white meeting table", "a compact conference table for four"] },
  long: { params: { width: 3.6, depth: 1.3, wood: "walnut" }, requests: ["a long 3.6 m walnut boardroom table", "a large conference table for fourteen"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, wood }) => {
  const topZ = DESK_HEIGHT - TOP_THICKNESS, pedestals = Math.max(2, Math.ceil(W / BASE.maxSpan));
  const xs = Array.from({ length: pedestals }, (_, i) => (-W / 2 + BASE.fromEnd) + i * ((W - 2 * BASE.fromEnd) / (pedestals - 1)));
  const moduleCount = Math.max(1, Math.floor(W / MODULE.spacing) - 1);
  const modules = Array.from({ length: moduleCount }, (_, i) => (i - (moduleCount - 1) / 2) * MODULE.spacing);
  return [
    k.group("Pedestals", ...xs.map((x) => k.group("Pedestal",
      k.box("Slab", { at: [x, 0, BASE.footHeight], size: [BASE.thickness, BASE.depth, topZ - BASE.footHeight], mat: wood }),
      k.box("Foot", { at: [x, 0, 0], size: [BASE.footWidth, BASE.depth + 0.1, BASE.footHeight], mat: "black" })))),
    k.box("Top", { at: [0, 0, topZ], size: [W, D, TOP_THICKNESS], mat: wood }),
    k.group("Power modules", ...modules.map((x) => k.box("Module", { at: [x, 0, DESK_HEIGHT], size: [...MODULE.size, MODULE.thickness], mat: "black" }))),
  ];
});
