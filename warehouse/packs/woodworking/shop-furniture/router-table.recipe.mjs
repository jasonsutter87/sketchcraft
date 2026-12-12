import { assemble } from "../../../kit/model.mjs";
import { cabinet, legFrame } from "../../../kit/fixtures.mjs";

const TOP_THICKNESS = 0.044;
const OVERHANG = 0.02;
const PLATE = { size: [0.3, 0.2], thickness: 0.004 };
const BIT_HOLE = { radius: 0.02, rise: 0.005 };
const FENCE = { width: 0.8, depth: 0.05, height: 0.08, y: 0.08, port: { radius: 0.03, length: 0.1 } }; // width as a share of the table
const HEIGHTS = { cabinet: 0.9, benchtop: 0.25 };
const BENCHTOP_LEG = { size: 0.04, apron: { height: 0.05, thickness: 0.02 } };

export const meta = {
  id: "router-table",
  name: "Router table",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "router table", "router", "fence", "dust port", "shop"],
  description: "A router table: a 4.4 cm laminated top with a steel insert plate and bit opening, a straight fence with a dust port, on a two-drawer cabinet (the top is 90 cm high) or as a benchtop unit on short legs (25 cm). 70 x 50 cm by default; the fence stands 8 cm above the top.",
  params: {
    width: { default: 0.7, min: 0.5, max: 1.2, unit: "m" },
    depth: { default: 0.5, min: 0.4, max: 0.8, unit: "m" },
    base: { default: "cabinet", options: ["cabinet", "benchtop"] },
  },
  size: (p) => [p.width, p.depth, HEIGHTS[p.base] + FENCE.height],
};

export const variants = {
  default: { params: {}, requests: ["a router table", "a router table on a cabinet with a fence and dust port", "a 70 cm shop router table"] },
  benchtop: { params: { base: "benchtop" }, requests: ["a benchtop router table", "a small router table that sits on a bench"] },
  large: { params: { width: 1, depth: 0.65 }, requests: ["a large 1 m router table", "a big router table with a wide fence"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, base }) => {
  const H = HEIGHTS[base], topZ = H - TOP_THICKNESS, surface = H, baseW = W - 2 * OVERHANG, baseD = D - 2 * OVERHANG;
  const support = base === "cabinet"
    ? cabinet(k, { name: "Cabinet", at: [0, 0, 0], w: baseW, d: baseD, h: topZ, toe: 0.08, rows: [{ type: "drawers", share: 1, count: 2 }], mat: "birchPly", frontMat: "birchPly" })
    : legFrame(k, { at: [0, 0, 0], w: baseW, d: baseD, h: topZ, leg: BENCHTOP_LEG.size, apron: BENCHTOP_LEG.apron, mat: "pine" });
  return [
    support,
    k.box("Top", { at: [0, 0, topZ], size: [W, D, TOP_THICKNESS], mat: "white" }),
    k.group("Insert",
      k.box("Plate", { at: [0, 0, surface], size: [...PLATE.size, PLATE.thickness], mat: "steel" }),
      k.cyl("Bit opening", { at: [0, 0, surface + PLATE.thickness], r: BIT_HOLE.radius, h: BIT_HOLE.rise, mat: "black" })),
    k.group("Fence",
      k.box("Fence", { at: [0, FENCE.y, surface], size: [FENCE.width * W, FENCE.depth, FENCE.height], mat: "steel" }),
      k.cyl("Dust port", { at: [0, FENCE.y + FENCE.depth / 2, surface + FENCE.height / 2], r: FENCE.port.radius, h: FENCE.port.length, axis: "y", mat: "black" })),
  ];
});
