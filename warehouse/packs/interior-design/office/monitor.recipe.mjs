import { assemble } from "../../../kit/model.mjs";

const SIZES = { "24 in": [0.54, 0.32], "27 in": [0.61, 0.36], "34 in ultrawide": [0.8, 0.34] }; // panel width and height
const BEZEL = 0.012;
const PANEL_DEPTH = 0.02;
const SCREEN_DEPTH = 0.003;
const STAND = { neck: [0.06, 0.03, 0.12], base: [0.24, 0.2, 0.012], lift: 0.08 }; // lift: the panel hangs this far down the neck
const PANEL_BOTTOM = STAND.base[2] + STAND.neck[2] - STAND.lift;

export const meta = {
  id: "monitor",
  name: "Computer monitor",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "monitor", "display", "computer", "screen", "desk"],
  description: "A flat panel monitor on a stand: a thin black bezel around a glowing screen, a neck and a flat base. A 27 inch 61 x 36 cm panel by default, 48 cm tall on its stand; 24 inch and 34 inch ultrawide sizes. It stands on the desk at z = 0 and faces -Y.",
  params: { size: { default: "27 in", options: Object.keys(SIZES) } },
  size: (p) => [Math.max(SIZES[p.size][0], STAND.base[0]), STAND.base[1], PANEL_BOTTOM + SIZES[p.size][1]],
};

export const variants = {
  default: { params: {}, requests: ["a monitor", "a 27 inch computer monitor on a stand", "a flat screen display for a desk"] },
  small: { params: { size: "24 in" }, requests: ["a 24 inch monitor", "a small computer display"] },
  ultrawide: { params: { size: "34 in ultrawide" }, requests: ["a 34 inch ultrawide monitor", "a curved looking wide screen display"] },
};

export const build = (input) => assemble(meta, input, (k, { size }) => {
  const [W, H] = SIZES[size], baseZ = STAND.base[2], panelZ = PANEL_BOTTOM, neckY = STAND.base[1] / 2 - STAND.neck[1] / 2 - 0.02;
  return [
    k.group("Stand",
      k.box("Base", { at: [0, 0, 0], size: STAND.base, mat: "steel" }),
      k.box("Neck", { at: [0, neckY, baseZ], size: STAND.neck, mat: "steel" })),
    k.group("Panel",
      k.box("Bezel", { at: [0, neckY - STAND.neck[1] / 2 - PANEL_DEPTH / 2, panelZ], size: [W, PANEL_DEPTH, H], mat: "black" }),
      k.box("Screen", { at: [0, neckY - STAND.neck[1] / 2 - PANEL_DEPTH - SCREEN_DEPTH / 2 + 0.001, panelZ + BEZEL], size: [W - 2 * BEZEL, SCREEN_DEPTH, H - 2 * BEZEL], mat: "display" })),
  ];
});
