import { assemble } from "../../../kit/model.mjs";

const FRAME = { depth: 0.03, border: 0.035 };
const MAT = { border: 0.06, depth: 0.01, y: -0.021 }; // y: the mat's centre, behind the frame's front
const LAYER = 0.004;
const ART_Y = { sky: -0.02, hills: -0.022, sun: -0.021 }; // each layer's centre: the hills and sun stand in front of the sky
const FRAME_MATS = ["walnut", "oak", "black", "brass", "paintedWhite"];
const HILLS_SHARE = 0.38;
const SUN = { x: 0.25, z: 0.7, share: 0.12 }; // the sun's centre as a share of the art's width and height; its radius as a share of the width

export const meta = {
  id: "framed-picture",
  name: "Framed picture",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "picture", "frame", "art", "wall", "gallery"],
  description: "A framed picture on the wall: a wood or metal frame with a white mat round a small landscape (sky, hills and sun). 50 x 70 cm portrait by default, hung with its bottom edge 1 m up. The back is flat against the wall plane (y = 0).",
  params: {
    width: { default: 0.5, min: 0.2, max: 1.5, unit: "m" },
    height: { default: 0.7, min: 0.2, max: 1.2, unit: "m" },
    hangHeight: { default: 1, min: 0.5, max: 1.7, unit: "m" },
    frame: { default: "walnut", options: FRAME_MATS },
  },
  size: (p) => [p.width, FRAME.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a framed picture", "a 50 x 70 cm framed landscape print on the wall", "a walnut picture frame with a white mat"] },
  landscape: { params: { width: 0.9, height: 0.6, frame: "oak" }, requests: ["a wide 90 cm framed landscape picture", "a large oak framed print over the sofa"] },
  small: { params: { width: 0.25, height: 0.3, frame: "black" }, requests: ["a small black framed picture", "a 25 x 30 cm gallery wall frame"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, hangHeight: z0, frame }) => {
  const inset = FRAME.border + MAT.border, artW = W - 2 * inset, artH = H - 2 * inset, artZ = z0 + inset, openW = W - 2 * FRAME.border, openH = H - 2 * FRAME.border;
  return [
    k.group("Frame",
      k.box("Top", { at: [0, -FRAME.depth / 2, z0 + H - FRAME.border], size: [W, FRAME.depth, FRAME.border], mat: frame }),
      k.box("Bottom", { at: [0, -FRAME.depth / 2, z0], size: [W, FRAME.depth, FRAME.border], mat: frame }),
      ...[-1, 1].map((s) => k.box("Side", { at: [s * (W / 2 - FRAME.border / 2), -FRAME.depth / 2, z0 + FRAME.border], size: [FRAME.border, FRAME.depth, openH], mat: frame }))),
    k.group("Mat",
      k.box("Top", { at: [0, MAT.y, z0 + H - inset], size: [openW, MAT.depth, MAT.border], mat: "paintedWhite" }),
      k.box("Bottom", { at: [0, MAT.y, z0 + FRAME.border], size: [openW, MAT.depth, MAT.border], mat: "paintedWhite" }),
      ...[-1, 1].map((s) => k.box("Side", { at: [s * (artW / 2 + MAT.border / 2), MAT.y, artZ], size: [MAT.border, MAT.depth, artH], mat: "paintedWhite" }))),
    k.group("Art",
      k.box("Sky", { at: [0, ART_Y.sky, artZ], size: [artW, LAYER, artH], mat: "tile" }),
      k.box("Hills", { at: [0, ART_Y.hills, artZ], size: [artW, LAYER, artH * HILLS_SHARE], mat: "sage" }),
      k.cyl("Sun", { at: [-artW / 2 + SUN.x * artW, ART_Y.sun - LAYER / 2, artZ + SUN.z * artH], r: SUN.share * artW, h: LAYER, axis: "y", mat: "terracotta" })),
  ];
});
