import { assemble } from "../../../kit/model.mjs";
import { FRAME_FINISH_PARAM, SASH_DEPTH, WINDOW, sash, windowFrame, windowOpening, windowSize } from "../../../kit/openings.mjs";

const BEAD = 0.02; // the fixed pane is held by a thin frame round the glass

export const meta = {
  id: "picture-window",
  name: "Picture window",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "window", "picture window", "fixed window", "wall unit", "glazing"],
  description: "A wall-ready picture window: a big fixed pane in a frame with an inside stool, with an optional grid of bars. 1.52 x 1.22 m by default; wider and taller sizes with a three-over-two grid.",
  params: {
    width: { default: 1.52, min: 0.8, max: 3, unit: "m" },
    height: { default: 1.22, min: 0.6, max: 2, unit: "m" },
    cols: { default: 1, min: 1, max: 5 },
    rows: { default: 1, min: 1, max: 4 },
    finish: FRAME_FINISH_PARAM,
  },
  size: (p) => windowSize([p.width, p.height]),
};

export const variants = {
  default: { params: {}, requests: ["a picture window", "a big fixed picture window, 152 x 122 cm", "a single-pane picture window"] },
  grid: { params: { cols: 2, rows: 2, finish: "black" }, requests: ["a picture window with a four-pane grid, black", "a black-framed picture window with muntins"] },
  wide: { params: { width: 2.44, height: 1.52, cols: 3, rows: 2 }, requests: ["a wide picture window, 2.44 m", "a three-over-two picture window for the living room"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, cols, rows, finish }) => {
  const [innerW, innerH] = windowOpening([width, height]);
  return [
    windowFrame(k, { size: [width, height], mat: finish }),
    sash(k, { name: "Fixed pane", at: [0, 0, WINDOW.sill], w: innerW, h: innerH, border: BEAD, t: SASH_DEPTH, cols, rows, bar: 0.03, mat: finish }),
  ];
});
