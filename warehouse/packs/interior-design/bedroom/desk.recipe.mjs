import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, cabinet } from "../../../kit/fixtures.mjs";

const TOP_THICKNESS = 0.03;
const PEDESTAL_WIDTH = 0.4;
const FRONT_SETBACK = 0.04; // a pedestal's front stands this far behind the top's edge, so its pulls stay within it
const LEG_PANEL = { thickness: 0.04, inset: 0.03 };
const DRAWERS = 3;

export const meta = {
  id: "desk",
  name: "Desk",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "desk", "office", "study", "drawers", "furniture"],
  description: "A writing desk: a slab top on a drawer pedestal at one end and a leg panel at the other (or two pedestals, or two panels). 1.2 m wide, 60 cm deep and 75 cm tall with one pedestal by default. Choose the wood.",
  params: {
    width: { default: 1.2, min: 0.9, max: 2, unit: "m" },
    depth: { default: 0.6, min: 0.45, max: 0.9, unit: "m" },
    height: { default: 0.75, min: 0.7, max: 0.8, unit: "m" },
    pedestals: { default: 1, min: 0, max: 2, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a desk", "a 1.2 m writing desk with a drawer pedestal", "a bedroom study desk with drawers"] },
  compact: { params: { width: 1, depth: 0.5, pedestals: 0, wood: "paintedWhite" }, requests: ["a small white desk, 1 m wide", "a compact desk with no drawers"] },
  executive: { params: { width: 1.6, depth: 0.75, pedestals: 2, wood: "walnut" }, requests: ["a large 1.6 m desk with two drawer pedestals", "an executive walnut desk"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H, pedestals, wood }) => {
  const underH = H - TOP_THICKNESS, sideX = (W - PEDESTAL_WIDTH) / 2 - 0.0, panelX = W / 2 - LEG_PANEL.inset - LEG_PANEL.thickness / 2;
  // the pedestals take the left end first, then the right
  const support = (side, index) => (index < pedestals
    ? cabinet(k, { name: "Pedestal", at: [side * sideX, FRONT_SETBACK / 2, 0], w: PEDESTAL_WIDTH, d: D - FRONT_SETBACK, h: underH, toe: 0, rows: [{ type: "drawers", share: 1, count: DRAWERS }], mat: wood, frontMat: wood })
    : k.box("Leg panel", { at: [side * panelX, 0, 0], size: [LEG_PANEL.thickness, D - 2 * LEG_PANEL.inset, underH], mat: wood }));
  return [
    k.box("Top", { at: [0, 0, underH], size: [W, D, TOP_THICKNESS], mat: wood }),
    support(-1, 0), support(1, 1),
  ];
});
