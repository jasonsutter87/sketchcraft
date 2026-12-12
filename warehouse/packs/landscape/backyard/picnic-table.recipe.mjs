import { assemble } from "../../../kit/model.mjs";
import { OUTDOOR_WOOD_PARAM } from "../../../kit/fixtures.mjs";

const TOP = { depth: 0.76, boards: 5, thickness: 0.035 };
const BENCH = { depth: 0.3, thickness: 0.04, heightShare: 0.6 }; // heightShare: the seat's height as a share of the table's
const FRAME = { size: 0.045, fromEnds: 0.3, legFoot: 0.65, legTop: 0.2 }; // legFoot, legTop: how far each leg's ends stand from the centre line (y)
const BENCH_CENTRE = 0.6; // the benches' centres, from the centre line

export const meta = {
  id: "picnic-table",
  name: "Picnic table",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "picnic table", "table", "bench", "outdoor", "furniture"],
  description: "A wooden picnic table with two attached benches on A-frame ends: five tabletop boards and a bench seat each side. 1.8 m long, 1.5 m deep overall and 76 cm tall (benches 46 cm) by default.",
  params: {
    length: { default: 1.8, min: 1.2, max: 2.6, unit: "m" },
    height: { default: 0.76, min: 0.5, max: 0.8, unit: "m" },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.length, 2 * (BENCH_CENTRE + BENCH.depth / 2), p.height],
};

export const variants = {
  default: { params: {}, requests: ["a picnic table", "a wooden picnic table with two benches, 1.8 m", "an outdoor picnic table for six"] },
  long: { params: { length: 2.4, wood: "pine" }, requests: ["a long 2.4 m picnic table", "a big picnic table for eight"] },
  kids: { params: { length: 1.2, height: 0.5, wood: "paintedWhite" }, requests: ["a small kids picnic table", "a child-size picnic table, 1.2 m"] },
};

export const build = (input) => assemble(meta, input, (k, { length: L, height: H, wood }) => {
  const topZ = H - TOP.thickness, benchTop = H * BENCH.heightShare, benchZ = benchTop - BENCH.thickness, boardW = TOP.depth / TOP.boards;
  const supportZ = benchZ - FRAME.size, braceZ = topZ - FRAME.size;
  const endFrame = (side) => {
    const x = side * (L / 2 - FRAME.fromEnds);
    const legs = [-1, 1].map((s) => k.beam(`Leg`, { c: x, width: FRAME.size, from: [s * FRAME.legFoot, 0], to: [s * FRAME.legTop, braceZ], t: FRAME.size, mat: wood, grounded: true }));
    return k.group("End frame", ...legs,
      k.box("Bench support", { at: [x, 0, supportZ], size: [FRAME.size, 2 * BENCH_CENTRE, FRAME.size], mat: wood }),
      k.box("Top support", { at: [x, 0, braceZ], size: [FRAME.size, TOP.depth, FRAME.size], mat: wood }));
  };
  return [
    endFrame(-1), endFrame(1),
    k.slats("Tabletop", { at: [0, -TOP.depth / 2 + boardW / 2, topZ], size: [L, boardW, TOP.thickness], count: TOP.boards, pitch: [0, boardW, 0], mat: wood }),
    k.group("Benches", ...[-1, 1].map((side) => k.box("Seat", { at: [0, side * BENCH_CENTRE, benchZ], size: [L, BENCH.depth, BENCH.thickness], mat: wood }))),
  ];
});
