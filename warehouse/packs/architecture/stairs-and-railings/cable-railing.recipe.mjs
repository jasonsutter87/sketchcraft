import { assemble } from "../../../kit/model.mjs";
import { GUARD_HEIGHT } from "../../../kit/dimensions.mjs";
import { OUTDOOR_WOOD_PARAM } from "../../../kit/fixtures.mjs";

const POST = { size: 0.05, maxSpan: 1.2 }; // steel posts: the cable sags if they stand further apart than this
const RAIL = { depth: 0.06, thickness: 0.04 };
const CABLE = { radius: 0.003, pitch: 0.09, bottom: 0.1 }; // the gap between cables stays under 10 cm

export const meta = {
  id: "cable-railing",
  name: "Cable railing",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "railing", "cable railing", "guard", "deck railing", "modern", "stainless"],
  description: "A cable guard: slim steel posts (no more than 1.2 m apart) carry rows of 6 mm stainless cables about 9 cm apart under a wood cap rail, a see-through deck and stair guard. 1.8 m long and 1.07 m (42 in) tall by default.",
  params: {
    length: { default: 1.8, min: 0.6, max: 4, unit: "m" },
    height: { default: GUARD_HEIGHT, min: 0.9, max: 1.2, unit: "m" },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.length, RAIL.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a cable railing", "a 1.8 m stainless cable deck railing", "a cable guard rail with a wood cap"] },
  long: { params: { length: 3.6, wood: "pine" }, requests: ["a long 3.6 m cable railing with a middle post", "a three-post cable guard run"] },
  low: { params: { length: 1.2, height: 0.9, wood: "paintedWhite" }, requests: ["a low 90 cm cable railing", "a short white-capped cable guard"] },
};

export const build = (input) => assemble(meta, input, (k, { length, height, wood }) => {
  const spans = Math.ceil((length - POST.size) / POST.maxSpan), postXs = Array.from({ length: spans + 1 }, (_, i) => -length / 2 + POST.size / 2 + (i * (length - POST.size)) / spans);
  const usable = height - RAIL.thickness - CABLE.bottom, count = Math.floor(usable / CABLE.pitch), pitch = usable / count;
  return [
    k.group("Posts", ...postXs.map((x, i) => k.box(`Post ${i + 1}`, { at: [x, 0, 0], size: [POST.size, POST.size, height - RAIL.thickness], mat: "steel" }))),
    k.box("Cap rail", { at: [0, 0, height - RAIL.thickness], size: [length, RAIL.depth, RAIL.thickness], mat: wood }),
    k.group("Cables", ...Array.from({ length: count }, (_, i) => k.cyl(`Cable ${i + 1}`, { at: [-length / 2 + POST.size / 2, 0, CABLE.bottom + (i + 0.5) * pitch], r: CABLE.radius, h: length - POST.size, axis: "x", mat: "stainless" }))),
  ];
});
