import { assemble } from "../../../kit/model.mjs";
import { GUARD_HEIGHT } from "../../../kit/dimensions.mjs";

const GLASS = { thickness: 0.012, gap: 0.02 };
const SHOE = { depth: 0.08, height: 0.1 }; // the base channel the glass stands in
const CAP = { depth: 0.06, height: 0.05 };

export const meta = {
  id: "glass-railing",
  name: "Glass railing",
  category: "Architecture",
  pack: "Stairs and railings",
  tags: ["architecture", "railing", "glass railing", "glass balustrade", "guard", "balcony", "modern"],
  description: "A frameless glass guard: toughened glass panels 12 mm thick stand in a steel base shoe and carry a stainless handrail cap, with a 2 cm joint between panels. 1.2 m panels, 1.07 m (42 in) tall; one panel by default, up to four in a run.",
  params: {
    panels: { default: 1, min: 1, max: 4 },
    panelWidth: { default: 1.2, min: 0.6, max: 1.8, unit: "m" },
    height: { default: GUARD_HEIGHT, min: 0.9, max: 1.3, unit: "m" },
  },
  size: (p) => [p.panels * p.panelWidth + (p.panels - 1) * GLASS.gap, SHOE.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a glass railing", "a frameless glass balustrade panel, 1.2 m", "a glass guard panel on a base shoe"] },
  run: { params: { panels: 3 }, requests: ["a glass railing run of three panels", "a 3.7 m glass balcony guard"] },
  wide: { params: { panels: 2, panelWidth: 1.6, height: 1.1 }, requests: ["a wide two-panel glass guard, 1.6 m panels", "a tall glass terrace railing"] },
};

export const build = (input) => assemble(meta, input, (k, { panels, panelWidth, height }) => {
  const length = panels * panelWidth + (panels - 1) * GLASS.gap, glassTop = height - CAP.height;
  return [
    k.box("Base shoe", { at: [0, 0, 0], size: [length, SHOE.depth, SHOE.height], mat: "steel" }),
    k.group("Glass", ...Array.from({ length: panels }, (_, i) => k.box(`Panel ${i + 1}`, { at: [-length / 2 + panelWidth / 2 + i * (panelWidth + GLASS.gap), 0, SHOE.height], size: [panelWidth, GLASS.thickness, glassTop - SHOE.height], mat: "glass" }))),
    k.box("Handrail cap", { at: [0, 0, glassTop], size: [length, CAP.depth, CAP.height], mat: "stainless" }),
  ];
});
