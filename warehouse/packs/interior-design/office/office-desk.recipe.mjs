import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, cabinet } from "../../../kit/fixtures.mjs";
import { DESK_HEIGHT } from "../../../kit/dimensions.mjs";

const TOP_THICKNESS = 0.03;
const PEDESTAL = { width: 0.42, setback: 0.04, drawers: 3 };
const PANEL = { thickness: 0.03, inset: 0.03 };
const MODESTY = { thickness: 0.018, fromFloor: 0.2, setback: 0.05 };
const GROMMET = { radius: 0.03, fromBack: 0.1, fromEnd: 0.25 };

export const meta = {
  id: "office-desk",
  name: "Office desk",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "desk", "workstation", "drawers", "furniture", "computer desk"],
  description: "A computer desk: a slab top with a cable grommet, a three-drawer pedestal at one end (or two), a leg panel at the other and a modesty panel across the back. 1.6 m x 80 cm and 75 cm tall by default. Choose the wood.",
  params: {
    width: { default: 1.6, min: 1.1, max: 2.2, unit: "m" },
    depth: { default: 0.8, min: 0.6, max: 1, unit: "m" },
    pedestals: { default: 1, min: 0, max: 2, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, p.depth, DESK_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["an office desk", "a 1.6 m computer desk with a drawer pedestal", "a workstation desk with a modesty panel"] },
  small: { params: { width: 1.2, depth: 0.65, pedestals: 0, wood: "paintedWhite" }, requests: ["a small 1.2 m white office desk", "a compact desk with no drawers for a home office"] },
  executive: { params: { width: 2, depth: 0.9, pedestals: 2, wood: "walnut" }, requests: ["an executive walnut desk with two pedestals", "a big 2 m office desk with drawers on both sides"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, pedestals, wood }) => {
  const underH = DESK_HEIGHT - TOP_THICKNESS, sideX = (W - PEDESTAL.width) / 2, panelX = W / 2 - PANEL.inset - PANEL.thickness / 2;
  const support = (side, index) => (index < pedestals
    ? cabinet(k, { name: "Pedestal", at: [side * sideX, PEDESTAL.setback / 2, 0], w: PEDESTAL.width, d: D - PEDESTAL.setback, h: underH, toe: 0, rows: [{ type: "drawers", share: 1, count: PEDESTAL.drawers }], mat: wood, frontMat: wood })
    : k.box("Leg panel", { at: [side * panelX, 0, 0], size: [PANEL.thickness, D - 2 * PANEL.inset, underH], mat: wood }));
  return [
    k.box("Top", { at: [0, 0, underH], size: [W, D, TOP_THICKNESS], mat: wood, top: [{ type: "basin", x: W / 2 - GROMMET.fromEnd, y: D / 2 - GROMMET.fromBack, r: GROMMET.radius, depth: TOP_THICKNESS, floor: "black" }] }),
    support(-1, 0), support(1, 1),
    k.box("Modesty panel", { at: [0, D / 2 - MODESTY.setback, MODESTY.fromFloor], size: [W - 2 * (PANEL.inset + PANEL.thickness), MODESTY.thickness, underH - MODESTY.fromFloor], mat: wood }),
  ];
});
