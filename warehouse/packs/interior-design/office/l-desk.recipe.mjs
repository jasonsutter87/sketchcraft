import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, cabinet } from "../../../kit/fixtures.mjs";
import { DESK_HEIGHT } from "../../../kit/dimensions.mjs";

const TOP_THICKNESS = 0.03;
const MAIN_DEPTH = 0.7;
const RETURN_WIDTH = 0.55;
const PANEL = { thickness: 0.03, inset: 0.03 };
const PEDESTAL = { width: 0.42, setback: 0.04, drawers: 3 };

export const meta = {
  id: "l-desk",
  name: "L-shaped desk",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "desk", "l-shaped desk", "corner desk", "workstation", "furniture"],
  description: "An L-shaped corner desk: a 70 cm deep main run with a 55 cm wide return at the right end, one L-shaped top on a three-drawer pedestal and solid leg panels. 1.6 m wide and 1.5 m deep overall, 75 cm tall by default. Choose the wood.",
  params: {
    width: { default: 1.6, min: 1.2, max: 2.2, unit: "m" },
    length: { default: 1.5, min: 1.1, max: 2.2, unit: "m" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, p.length, DESK_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["an L-shaped desk", "a corner office desk with a return", "a 1.6 m L desk in oak"] },
  white: { params: { width: 1.4, length: 1.3, wood: "paintedWhite" }, requests: ["a white L-shaped desk, 1.4 by 1.3 m", "a compact corner desk in white"] },
  large: { params: { width: 2.1, length: 1.9, wood: "walnut" }, requests: ["a large walnut L desk", "an executive L-shaped desk 2.1 m wide"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, length: L, wood }) => {
  const underH = DESK_HEIGHT - TOP_THICKNESS, x = W / 2, y = -MAIN_DEPTH / 2, back = y + L, inner = x - RETURN_WIDTH, t = PANEL.thickness, i = PANEL.inset;
  const outline = [[-x, y], [x, y], [x, back], [inner, back], [inner, y + MAIN_DEPTH], [-x, y + MAIN_DEPTH]];
  return [
    k.extrude("Top", { points: outline.map(([px, py]) => [px, py, underH]), dist: TOP_THICKNESS, toward: [0, 0, 1], mat: wood }),
    cabinet(k, { name: "Pedestal", at: [-x + PEDESTAL.width / 2 + i, PEDESTAL.setback / 2, 0], w: PEDESTAL.width, d: MAIN_DEPTH - PEDESTAL.setback, h: underH, toe: 0, rows: [{ type: "drawers", share: 1, count: PEDESTAL.drawers }], mat: wood, frontMat: wood }),
    k.group("Leg panels",
      k.box("Right side", { at: [x - i - t / 2, (y + i + back - i) / 2, 0], size: [t, L - 2 * i, underH], mat: wood }),
      k.box("Return end", { at: [(inner + x) / 2, back - i - t / 2, 0], size: [RETURN_WIDTH - 2 * i - 2 * t, t, underH], mat: wood })),
  ];
});
