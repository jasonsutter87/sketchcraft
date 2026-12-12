import { assemble } from "../../../kit/model.mjs";
import { legFrame } from "../../../kit/fixtures.mjs";

const TOP_THICKNESS = 0.03;
const OVERHANG = 0.03;
const LEG = 0.05;
const APRON = { height: 0.08, thickness: 0.025 };
const ROLLER = { radius: 0.03, bracket: 0.02 };

export const meta = {
  id: "outfeed-table",
  name: "Outfeed table",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "outfeed table", "table saw", "roller", "shop", "support"],
  description: "A table saw outfeed table: a white melamine top on a light pine leg frame with a steel roller across the near edge for sheets to run onto. 76 cm wide, 1 m deep and 90 cm tall by default (the usual table saw height).",
  params: {
    width: { default: 0.76, min: 0.5, max: 1.5, unit: "m" },
    depth: { default: 1, min: 0.6, max: 1.6, unit: "m" },
    height: { default: 0.9, min: 0.8, max: 1, unit: "m" },
  },
  size: (p) => [p.width, p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["an outfeed table", "a table saw outfeed table with a roller", "a 90 cm tall shop outfeed support table"] },
  wide: { params: { width: 1.2, depth: 1.5 }, requests: ["a wide outfeed table for sheet goods, 1.2 x 1.5 m", "a large outfeed table"] },
  low: { params: { height: 0.82, depth: 0.8 }, requests: ["a low 82 cm outfeed table", "a short outfeed table for a contractor saw"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H }) => {
  const topZ = H - TOP_THICKNESS, rollerY = -D / 2 + ROLLER.radius, topFront = -D / 2 + 2 * ROLLER.radius;
  return [
    legFrame(k, { at: [0, 0, 0], w: W - 2 * OVERHANG, d: D - 2 * OVERHANG, h: topZ, leg: LEG, apron: APRON, mat: "pine" }),
    k.box("Top", { at: [0, (topFront + D / 2) / 2, topZ], size: [W, D / 2 - topFront, TOP_THICKNESS], mat: "white" }),
    k.group("Roller",
      k.cyl("Tube", { at: [-W / 2 + ROLLER.bracket, rollerY, H - ROLLER.radius], r: ROLLER.radius, h: W - 2 * ROLLER.bracket, axis: "x", mat: "steel" }),
      ...[-1, 1].map((s) => k.box("Bracket", { at: [s * (W / 2 - ROLLER.bracket / 2), rollerY, topZ], size: [ROLLER.bracket, 2 * ROLLER.radius, TOP_THICKNESS], mat: "steel" }))),
  ];
});
