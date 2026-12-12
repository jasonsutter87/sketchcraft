import { assemble } from "../../../kit/model.mjs";
import { CASTER, casters, dogHoles, legFrame } from "../../../kit/fixtures.mjs";
import { WORKBENCH_HEIGHT } from "../../../kit/dimensions.mjs";
import { corners } from "../../../kit/shapes.mjs";

const TOP_THICKNESS = 0.06; // laminated hardwood
const OVERHANG = 0.03;
const LEG = 0.09;
const APRON = { height: 0.12, thickness: 0.04 };
const RAIL = { height: 0.06, thickness: 0.04 };
const RAIL_HEIGHT = 0.25; // lower rails above the feet
const SHELF_THICKNESS = 0.019;
const DOG_HOLE_MARGIN = 0.25; // from each end of the top
const DOG_HOLE_SETBACK = 0.09; // from the front edge
const VISE = { jaw: [0.045, 0.2, 0.1], screwRadius: 0.012, screwLength: 0.15, handleLength: 0.25, handleRadius: 0.008, fromFront: 0.15 };
const VISE_REACH = VISE.jaw[0] + VISE.screwLength;

export const meta = {
  id: "workbench",
  name: "Workbench",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "workbench", "bench", "vise", "shop", "dog holes"],
  description: "A classic workbench: a thick laminated oak top with a row of dog holes, a cast iron end vise, heavy legs with aprons and lower rails and a plywood shelf. 1.8 m x 65 cm and 91 cm tall by default; the rolling variant stands on locking casters and keeps the 91 cm top.",
  params: {
    width: { default: 1.8, min: 1.2, max: 2.4, unit: "m" },
    depth: { default: 0.65, min: 0.5, max: 0.9, unit: "m" },
    vise: { default: 1, options: [0, 1] },
    rolling: { default: 0, options: [0, 1] },
  },
  size: (p) => [p.width + p.vise * VISE_REACH, p.depth, WORKBENCH_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a workbench", "a classic 1.8 m woodworking bench with a vise", "an oak workbench with dog holes and a shelf"] },
  small: { params: { width: 1.2, depth: 0.55 }, requests: ["a small 1.2 m workbench with a vise", "a compact garage workbench"] },
  rolling: { params: { rolling: 1, vise: 0 }, requests: ["a rolling workbench on casters", "a mobile shop bench with a lower shelf"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, vise, rolling }) => {
  const footZ = rolling ? CASTER.height : 0, frameW = W - 2 * OVERHANG, frameD = D - 2 * OVERHANG, topZ = WORKBENCH_HEIGHT - TOP_THICKNESS;
  const holes = dogHoles({ x0: -W / 2 + DOG_HOLE_MARGIN, x1: W / 2 - DOG_HOLE_MARGIN, y: -D / 2 + DOG_HOLE_SETBACK });
  const jawY = -D / 2 + VISE.fromFront, screwZ = WORKBENCH_HEIGHT - VISE.jaw[2] / 2;
  return [
    ...(rolling ? [casters(k, { positions: corners(frameW / 2 - LEG / 2, frameD / 2 - LEG / 2), z: 0 })] : []),
    legFrame(k, { at: [0, 0, footZ], w: frameW, d: frameD, h: topZ - footZ, leg: LEG, apron: APRON, rail: RAIL, railZ: RAIL_HEIGHT, mat: "oak" }),
    k.box("Shelf", { at: [0, 0, footZ + RAIL_HEIGHT + RAIL.height], size: [frameW - 2 * LEG, frameD - 2 * LEG, SHELF_THICKNESS], mat: "birchPly" }),
    k.box("Top", { at: [0, 0, topZ], size: [W, D, TOP_THICKNESS], mat: "oak", top: holes }),
    ...(vise ? [k.group("Vise",
      k.box("Jaw", { at: [-W / 2 - VISE.jaw[0] / 2, jawY, WORKBENCH_HEIGHT - VISE.jaw[2]], size: VISE.jaw, mat: "castIron" }),
      k.cyl("Screw", { at: [-W / 2 - VISE_REACH, jawY, screwZ], r: VISE.screwRadius, h: VISE.screwLength, axis: "x", mat: "steel" }),
      k.cyl("Handle", { at: [-W / 2 - VISE_REACH + VISE.handleRadius, jawY - VISE.handleLength / 2, screwZ], r: VISE.handleRadius, h: VISE.handleLength, axis: "y", mat: "black" }))] : []),
  ];
});
