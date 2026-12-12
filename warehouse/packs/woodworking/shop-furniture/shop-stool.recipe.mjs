import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, legFrame } from "../../../kit/fixtures.mjs";

const SEAT = { radius: 0.18, thickness: 0.04 };
const FRAME = { size: 0.3, leg: 0.04, apron: { height: 0.05, thickness: 0.02 }, rail: { height: 0.03, thickness: 0.02 }, railShare: 0.35 };

export const meta = {
  id: "shop-stool",
  name: "Shop stool",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "stool", "shop stool", "seat", "bench", "workshop"],
  description: "A sturdy shop stool: a thick round seat on four square legs with aprons and a rail ring low down to rest your feet on. 61 cm (24 in) tall for working at a bench; choose the wood.",
  params: {
    height: { default: 0.61, min: 0.4, max: 0.8, unit: "m" },
    wood: WOOD_PARAM,
  },
  size: (p) => [2 * SEAT.radius, 2 * SEAT.radius, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a shop stool", "a 61 cm wooden workshop stool", "a round oak stool for the workbench"] },
  low: { params: { height: 0.46, wood: "pine" }, requests: ["a low 46 cm pine stool", "a short shop stool for sitting at a low bench"] },
  tall: { params: { height: 0.76, wood: "walnut" }, requests: ["a tall 76 cm bar height shop stool", "a walnut counter stool for the shop"] },
};

export const build = (input) => assemble(meta, input, (k, { height, wood }) => [
  legFrame(k, { at: [0, 0, 0], w: FRAME.size, d: FRAME.size, h: height - SEAT.thickness, leg: FRAME.leg, apron: FRAME.apron, rail: FRAME.rail, railZ: (height - SEAT.thickness) * FRAME.railShare, mat: wood }),
  k.cyl("Seat", { at: [0, 0, height - SEAT.thickness], r: SEAT.radius, h: SEAT.thickness, mat: wood }),
]);
