import { assemble } from "../../../kit/model.mjs";
import { FRAME_FINISH_PARAM, SASH_DEPTH, SASH_LANE, WINDOW, sash, windowFrame, windowOpening, windowSize } from "../../../kit/openings.mjs";

const SASH = { border: 0.04, overlap: 0.04 };
const CATCH = [0.014, 0.012, 0.08];

export const meta = {
  id: "sliding-window",
  name: "Sliding window",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "window", "sliding window", "slider", "wall unit", "glazing"],
  description: "A wall-ready horizontal sliding window: a frame with an inside stool, a fixed sash behind and a sliding sash in front on its own lane, with a latch on the meeting stile. 1.22 x 0.91 m (4 x 3 ft) by default.",
  params: {
    width: { default: 1.22, min: 0.6, max: 2.4, unit: "m" },
    height: { default: 0.91, min: 0.4, max: 1.5, unit: "m" },
    finish: FRAME_FINISH_PARAM,
  },
  size: (p) => windowSize([p.width, p.height]),
};

export const variants = {
  default: { params: {}, requests: ["a sliding window", "a 4 x 3 ft horizontal sliding window", "a slider window, 122 x 91 cm"] },
  wide: { params: { width: 1.83, height: 1.22, finish: "black" }, requests: ["a wide black sliding window, 183 x 122 cm", "a big slider window for a bedroom"] },
  small: { params: { width: 0.91, height: 0.61 }, requests: ["a small sliding window, 91 x 61 cm", "a basement slider window"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, finish }) => {
  const [innerW, innerH] = windowOpening([width, height]), sashW = (innerW + SASH.overlap) / 2;
  const common = { w: sashW, h: innerH, border: SASH.border, t: SASH_DEPTH, mat: finish };
  const slidingX = innerW / 2 - sashW / 2;
  return [
    windowFrame(k, { size: [width, height], mat: finish }),
    sash(k, { name: "Fixed sash", at: [-slidingX, SASH_LANE, WINDOW.sill], ...common }),
    sash(k, { name: "Sliding sash", at: [slidingX, -SASH_LANE, WINDOW.sill], ...common }),
    k.box("Latch", { at: [slidingX - sashW / 2 + SASH.border / 2, -SASH_LANE - SASH_DEPTH / 2 - CATCH[1] / 2, WINDOW.sill + innerH / 2 - CATCH[2] / 2], size: CATCH, mat: "chrome" }),
  ];
});
