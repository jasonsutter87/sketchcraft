import { assemble } from "../../../kit/model.mjs";
import { caseBox } from "../../../kit/fixtures.mjs";
import { BASE_BOX_HEIGHT, BASE_CABINET_DEPTH, PLYWOOD_PANEL, TOE_KICK } from "../../../kit/dimensions.mjs";

const BOX_DEPTH = BASE_CABINET_DEPTH - 0.016;
const OPENING = 0.6; // the usable opening: the rest of the width is the blind part, which the neighbouring cabinet hides

export const meta = {
  id: "corner-cabinet-box",
  name: "Blind corner cabinet box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "cabinet", "corner cabinet", "blind corner", "carcass", "kitchen"],
  description: "A blind corner base cabinet box: a wide plywood box with a 60 cm opening and a blind panel closing the rest of its front (the part that tucks behind the cabinet round the corner), one shelf in the open part. 90 cm (36 in) wide by default; the blind panel is on the left.",
  params: { width: { default: 0.9, min: 0.8, max: 1.3, unit: "m" } },
  size: (p) => [p.width, BOX_DEPTH, BASE_BOX_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a blind corner cabinet box", "a 36 inch blind corner base cabinet carcass", "a plywood corner base cabinet box with a blind panel"] },
  long: { params: { width: 1.05 }, requests: ["a 42 inch blind corner base box", "a 1.05 m blind corner cabinet carcass"] },
  short: { params: { width: 0.8 }, requests: ["an 80 cm blind corner box", "a compact blind corner base cabinet carcass"] },
};

export const build = (input) => assemble(meta, input, (k, { width }) => {
  const blind = width - 2 * PLYWOOD_PANEL - OPENING, floor = TOE_KICK + PLYWOOD_PANEL, openW = OPENING;
  return [
    caseBox(k, { at: [0, 0, 0], w: width, d: BOX_DEPTH, h: BASE_BOX_HEIGHT, toe: TOE_KICK }),
    k.box("Blind panel", { at: [-width / 2 + PLYWOOD_PANEL + blind / 2, -BOX_DEPTH / 2 + PLYWOOD_PANEL / 2, floor], size: [blind, PLYWOOD_PANEL, BASE_BOX_HEIGHT - floor - PLYWOOD_PANEL], mat: "birchPly" }),
    k.box("Shelf", { at: [width / 2 - PLYWOOD_PANEL - openW / 2, 0, (floor + BASE_BOX_HEIGHT) / 2], size: [openW, BOX_DEPTH - 0.04, PLYWOOD_PANEL], mat: "birchPly" }),
  ];
});
