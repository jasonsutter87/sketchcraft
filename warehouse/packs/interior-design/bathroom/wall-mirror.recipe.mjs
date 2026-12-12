import { assemble } from "../../../kit/model.mjs";

const FRAME_DEPTH = 0.03;
const FRAME_BORDER = 0.03;
const GLASS_DEPTH = 0.006;
const GLASS_OVERLAP = 0.0025; // the mirror sits proud of the frame by its depth less this, so the two overlap
const DEPTH = FRAME_DEPTH + GLASS_DEPTH - GLASS_OVERLAP;

export const meta = {
  id: "wall-mirror",
  name: "Wall mirror",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "mirror", "wall", "decor", "vanity", "fixture"],
  description: "A framed bathroom wall mirror, rectangular or round, hung with its bottom edge 1 m up. 60 x 90 cm by default. The back is flat against the wall plane (y = 0) and it faces the room (-Y).",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.8, unit: "m" },
    height: { default: 0.9, min: 0.3, max: 1.5, unit: "m" },
    shape: { default: "rect", options: ["rect", "round"] },
    hangHeight: { default: 1, min: 0.8, max: 1.3, unit: "m" },
  },
  size: (p) => [p.width, DEPTH, p.shape === "round" ? p.width : p.height],
};

export const variants = {
  default: { params: {}, requests: ["a bathroom wall mirror", "a framed 60 by 90 cm mirror hung at 1 m", "a rectangular bathroom mirror with a wood frame"] },
  wide: { params: { width: 1.2, height: 0.8 }, requests: ["a wide 1.2 m mirror for a double vanity", "a large landscape bathroom mirror, 120 by 80"] },
  round: { params: { shape: "round", width: 0.6 }, requests: ["a round bathroom mirror, 60 cm across", "a circular wall mirror with a frame"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, shape, hangHeight }) => {
  const mirrorY = -FRAME_DEPTH - GLASS_DEPTH + GLASS_OVERLAP;
  if (shape === "round") {
    const r = width / 2;
    return [
      k.cyl("Frame", { at: [0, -FRAME_DEPTH, hangHeight + r], r, h: FRAME_DEPTH, axis: "y", mat: "walnut" }),
      k.cyl("Glass", { at: [0, mirrorY, hangHeight + r], r: r - FRAME_BORDER, h: GLASS_DEPTH, axis: "y", mat: "mirror" }),
    ];
  }
  return [
    k.box("Frame", { at: [0, -FRAME_DEPTH / 2, hangHeight], size: [width, FRAME_DEPTH, height], mat: "walnut" }),
    k.box("Glass", { at: [0, mirrorY + GLASS_DEPTH / 2, hangHeight + FRAME_BORDER], size: [width - 2 * FRAME_BORDER, GLASS_DEPTH, height - 2 * FRAME_BORDER], mat: "mirror" }),
  ];
});
