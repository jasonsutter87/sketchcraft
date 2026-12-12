import { assemble } from "../../../kit/model.mjs";
import { WINDOW_SIZE } from "../../../kit/dimensions.mjs";
import { FRAME_FINISH_PARAM, SASH_DEPTH, SASH_LANE, WINDOW, sash, windowFrame, windowOpening, windowSize } from "../../../kit/openings.mjs";

const SASH = { border: 0.05, meeting: 0.04 }; // the sashes overlap by this much at the meeting rail
const LATCH = [0.07, 0.016, 0.014];

export const meta = {
  id: "double-hung-window",
  name: "Double-hung window",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "window", "double-hung", "sash window", "wall unit", "glazing"],
  description: "A wall-ready double-hung window: a frame with an inside stool and two sashes that slide past each other, with a latch on the meeting rails and an optional grid of bars in each sash. 91 x 122 cm (36 x 48 in) by default, standing on z = 0.",
  params: {
    width: { default: WINDOW_SIZE[0], min: 0.5, max: 1.5, unit: "m" },
    height: { default: WINDOW_SIZE[1], min: 0.7, max: 2, unit: "m" },
    cols: { default: 1, min: 1, max: 4 },
    rows: { default: 1, min: 1, max: 4 },
    finish: FRAME_FINISH_PARAM,
  },
  size: (p) => windowSize([p.width, p.height]),
};

export const variants = {
  default: { params: {}, requests: ["a double-hung window", "a 36 x 48 inch double-hung window", "a sash window, 91 x 122 cm"] },
  colonial: { params: { cols: 2, rows: 3 }, requests: ["a colonial six-over-six double-hung window", "a double-hung window with a grid of bars"] },
  tall: { params: { width: 0.61, height: 1.52, rows: 2, finish: "walnut" }, requests: ["a tall narrow double-hung window, 61 x 152 cm", "a walnut sash window, two panes high"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, cols, rows, finish }) => {
  const [innerW, innerH] = windowOpening([width, height]), sashH = (innerH + SASH.meeting) / 2;
  const common = { w: innerW, h: sashH, border: SASH.border, t: SASH_DEPTH, cols, rows, bar: 0.02, mat: finish };
  return [
    windowFrame(k, { size: [width, height], mat: finish }),
    sash(k, { name: "Lower sash", at: [0, -SASH_LANE, WINDOW.sill], ...common }),
    sash(k, { name: "Upper sash", at: [0, SASH_LANE, WINDOW.sill + innerH - sashH], ...common }),
    k.box("Latch", { at: [0, -SASH_LANE - SASH_DEPTH / 2 - LATCH[1] / 2, WINDOW.sill + sashH - SASH.border / 2 - LATCH[2] / 2], size: LATCH, mat: "brass" }),
  ];
});
