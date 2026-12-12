import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM } from "../../../kit/fixtures.mjs";

const FRAME = { depth: 0.04, border: 0.04 };
const GLASS = { depth: 0.006, overlap: 0.0025 };
const FRAME_BOTTOM = 0.1; // the frame's lower edge, standing on the feet
const FOOT = { width: 0.05, depth: 0.4, height: FRAME_BOTTOM, inset: 0.04 };

export const meta = {
  id: "floor-mirror",
  name: "Floor mirror",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "mirror", "floor mirror", "full length", "decor", "furniture"],
  description: "A full-length freestanding mirror: a framed glass standing upright on two wooden feet. 50 cm wide, 40 cm deep at the feet and 1.6 m tall by default. Choose the wood.",
  params: {
    width: { default: 0.5, min: 0.3, max: 0.9, unit: "m" },
    height: { default: 1.6, min: 1, max: 2, unit: "m" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, FOOT.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a floor mirror", "a full length mirror on feet, 1.6 m", "a standing bedroom mirror"] },
  slim: { params: { width: 0.4, height: 1.4, wood: "paintedWhite" }, requests: ["a slim white full length mirror", "a narrow 40 cm floor mirror"] },
  dressing: { params: { width: 0.75, height: 1.8, wood: "walnut" }, requests: ["a large walnut dressing mirror, 1.8 m", "a wide 75 cm full length mirror"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, wood }) => {
  const frameH = H - FRAME_BOTTOM, glassY = -FRAME.depth / 2 - GLASS.depth / 2 + GLASS.overlap;
  return [
    k.box("Frame", { at: [0, 0, FRAME_BOTTOM], size: [W, FRAME.depth, frameH], mat: wood }),
    k.box("Glass", { at: [0, glassY, FRAME_BOTTOM + FRAME.border], size: [W - 2 * FRAME.border, GLASS.depth, frameH - 2 * FRAME.border], mat: "mirror" }),
    k.group("Feet", ...[-1, 1].map((side) => k.box("Foot", { at: [side * (W / 2 - FOOT.inset), 0, 0], size: [FOOT.width, FOOT.depth, FOOT.height], mat: wood }))),
  ];
});
