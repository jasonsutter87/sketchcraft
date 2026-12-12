import { assemble } from "../../../kit/model.mjs";
import { FRAME_FINISH_PARAM, SASH_DEPTH, WINDOW, sash, windowFrame, windowOpening, windowSize } from "../../../kit/openings.mjs";

const SASH = { border: 0.05 };
const MULLION = 0.045; // the post between two sashes
const CRANK = { radius: 0.016, reach: 0.03, arm: [0.07, 0.01, 0.014], fromSill: 0.03 };

export const meta = {
  id: "casement-window",
  name: "Casement window",
  category: "Architecture",
  pack: "Doors and windows",
  tags: ["architecture", "window", "casement", "crank window", "wall unit", "glazing"],
  description: "A wall-ready casement window: a frame with an inside stool, one or two side-hinged sashes (shown closed) with a crank handle each on the sill and an optional grid. 61 x 122 cm for one sash by default; 122 x 122 cm for a pair.",
  params: {
    width: { default: 0.61, min: 0.4, max: 1.8, unit: "m" },
    height: { default: 1.22, min: 0.5, max: 1.8, unit: "m" },
    sashes: { default: 1, min: 1, max: 2 },
    rows: { default: 1, min: 1, max: 4 },
    finish: FRAME_FINISH_PARAM,
  },
  size: (p) => windowSize([p.width, p.height]),
};

export const variants = {
  default: { params: {}, requests: ["a casement window", "a single 61 x 122 cm casement window with a crank", "a crank-out casement window"] },
  pair: { params: { width: 1.22, sashes: 2, rows: 3 }, requests: ["a double casement window with a grid, 122 cm", "a pair of casement windows with a mullion"] },
  wide: { params: { width: 0.91, height: 1.52, finish: "black" }, requests: ["a wide black casement window, 91 x 152 cm", "a tall single casement window"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, sashes, rows, finish }) => {
  const [innerW, innerH] = windowOpening([width, height]), sashW = (innerW - (sashes - 1) * MULLION) / sashes;
  const xs = Array.from({ length: sashes }, (_, i) => -innerW / 2 + sashW / 2 + i * (sashW + MULLION));
  const frontY = -SASH_DEPTH / 2;
  return [
    windowFrame(k, { size: [width, height], mat: finish }),
    ...(sashes === 2 ? [k.box("Mullion", { at: [0, 0, WINDOW.sill], size: [MULLION, SASH_DEPTH, innerH], mat: finish })] : []),
    k.group("Sashes", ...xs.map((x, i) => sash(k, { name: `Sash ${i + 1}`, at: [x, 0, WINDOW.sill], w: sashW, h: innerH, border: SASH.border, t: SASH_DEPTH, rows, cols: 1, bar: 0.02, mat: finish }))),
    k.group("Cranks", ...xs.map((x, i) => k.group(`Crank ${i + 1}`,
      k.cyl("Base", { at: [x, frontY - CRANK.reach, WINDOW.sill + CRANK.fromSill + CRANK.radius], r: CRANK.radius, h: CRANK.reach, axis: "y", mat: "chrome" }),
      k.box("Arm", { at: [x + CRANK.arm[0] / 2 - CRANK.radius, frontY - CRANK.reach - CRANK.arm[1] / 2, WINDOW.sill + CRANK.fromSill + CRANK.radius - CRANK.arm[2] / 2], size: CRANK.arm, mat: "chrome" })))),
  ];
});
