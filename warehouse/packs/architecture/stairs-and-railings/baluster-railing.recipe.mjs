import { assemble } from "../../../kit/model.mjs";
import { BALUSTER_GAP, GUARD_HEIGHT } from "../../../kit/dimensions.mjs";
import { OUTDOOR_WOOD_PARAM } from "../../../kit/fixtures.mjs";

const POST = 0.09;
const TOP_RAIL = { depth: 0.1, thickness: 0.045 };
const BOTTOM_RAIL = { depth: 0.05, thickness: 0.045, above: 0.1 };
const BALUSTER = 0.04;

export const meta = {
  id: "baluster-railing",
  name: "Baluster railing",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "railing", "guard rail", "baluster", "deck railing", "balustrade", "porch"],
  description: "A baluster guard section for a deck, porch or balcony: two square posts, a flat top rail, a bottom rail and square or round balusters spaced so a 10 cm ball cannot pass. 1.8 m long and 1.07 m (42 in) tall by default; choose the wood.",
  params: {
    length: { default: 1.8, min: 0.6, max: 3, unit: "m" },
    height: { default: GUARD_HEIGHT, min: 0.9, max: 1.2, unit: "m" },
    style: { default: "square", options: ["square", "round"] },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.length, TOP_RAIL.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a baluster railing", "a 1.8 m deck guard rail with square balusters", "a porch railing section, 42 inches tall"] },
  round: { params: { style: "round", wood: "paintedWhite", height: 0.91 }, requests: ["a white railing with round balusters, 91 cm", "a porch balustrade with turned balusters"] },
  long: { params: { length: 2.7, wood: "pine" }, requests: ["a long 2.7 m pine deck railing", "a long baluster guard section"] },
};

export const build = (input) => assemble(meta, input, (k, { length, height, style, wood }) => {
  const span = length - 2 * POST, count = Math.ceil((span - BALUSTER_GAP) / (BALUSTER + BALUSTER_GAP)), gap = (span - count * BALUSTER) / (count + 1);
  const pitch = BALUSTER + gap, first = -span / 2 + gap + BALUSTER / 2, balusterBase = BOTTOM_RAIL.above + BOTTOM_RAIL.thickness, balusterTop = height - TOP_RAIL.thickness;
  const balusters = style === "round"
    ? k.group("Balusters", ...Array.from({ length: count }, (_, i) => k.cyl(`Baluster ${i + 1}`, { at: [first + i * pitch, 0, balusterBase], r: BALUSTER / 2, h: balusterTop - balusterBase, mat: wood })))
    : k.slats("Balusters", { at: [first, 0, balusterBase], size: [BALUSTER, BALUSTER, balusterTop - balusterBase], count, pitch: [pitch, 0, 0], mat: wood });
  return [
    k.group("Posts", ...[-1, 1].map((s) => k.box("Post", { at: [s * (length / 2 - POST / 2), 0, 0], size: [POST, POST, height - TOP_RAIL.thickness], mat: wood }))),
    k.box("Top rail", { at: [0, 0, height - TOP_RAIL.thickness], size: [length, TOP_RAIL.depth, TOP_RAIL.thickness], mat: wood }),
    k.box("Bottom rail", { at: [0, 0, BOTTOM_RAIL.above], size: [span, BOTTOM_RAIL.depth, BOTTOM_RAIL.thickness], mat: wood }),
    balusters,
  ];
});
