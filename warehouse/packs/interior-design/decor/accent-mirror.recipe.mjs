import { assemble } from "../../../kit/model.mjs";

const FRAME_DEPTH = 0.03;
const BORDER = 0.03;
const GLASS_DEPTH = 0.006;
const GLASS_OVERLAP = 0.0025; // the glass stands proud of the frame by its depth less this, so the two overlap
const DEPTH = FRAME_DEPTH + GLASS_DEPTH - GLASS_OVERLAP;
const ARC_STEPS = 16;
const SHAPES = ["arch", "oval"];
const FRAMES = ["brass", "walnut", "black", "oak"];

/** the outline of an arched or oval mirror `w` x `h` standing on z0: [[x, z]] points */
function outline(shape, w, h, z0) {
  const r = w / 2, arc = (centreZ, radiusZ, from, to) => Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / ARC_STEPS;
    return [r * Math.cos(a), centreZ + radiusZ * Math.sin(a)];
  });
  if (shape === "oval") return arc(z0 + h / 2, h / 2, 0, 2 * Math.PI).slice(0, -1);
  return [[r, z0], ...arc(z0 + h - r, r, 0, Math.PI), [-r, z0]];
}

export const meta = {
  id: "accent-mirror",
  name: "Accent mirror",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "mirror", "arch mirror", "oval mirror", "wall", "accent"],
  description: "A decorative wall mirror with a slim frame: an arched top (a door shape) or an oval, in brass, walnut, black or oak. 60 x 120 cm arched by default, hung with its bottom edge 80 cm up. The back is flat against the wall plane (y = 0) and it faces the room (-Y).",
  params: {
    width: { default: 0.6, min: 0.3, max: 1.2, unit: "m" },
    height: { default: 1.2, min: 0.4, max: 2, unit: "m" },
    shape: { default: "arch", options: SHAPES },
    frame: { default: "brass", options: FRAMES },
    hangHeight: { default: 0.8, min: 0.4, max: 1.4, unit: "m" },
  },
  size: (p) => [p.width, DEPTH, p.height],
};

export const variants = {
  default: { params: {}, requests: ["an accent mirror", "an arched wall mirror with a brass frame", "a 60 x 120 cm arch mirror for the hall"] },
  oval: { params: { shape: "oval", width: 0.6, height: 0.9, frame: "walnut" }, requests: ["an oval wall mirror with a walnut frame", "a 60 x 90 cm oval accent mirror"] },
  round: { params: { shape: "oval", width: 0.8, height: 0.8, frame: "black", hangHeight: 1 }, requests: ["a round black framed wall mirror, 80 cm", "a large circular accent mirror"] },
};

export const build = (input) => assemble(meta, input, (k, { width, height, shape, frame, hangHeight }) => {
  const glassY = -FRAME_DEPTH - GLASS_DEPTH + GLASS_OVERLAP;
  const plate = (name, w, h, z0, y, depth, mat) => k.extrude(name, { points: outline(shape, w, h, z0).map(([x, z]) => [x, y, z]), dist: depth, toward: [0, 1, 0], mat });
  return [
    plate("Frame", width, height, hangHeight, -FRAME_DEPTH, FRAME_DEPTH, frame),
    plate("Glass", width - 2 * BORDER, height - 2 * BORDER, hangHeight + BORDER, glassY, GLASS_DEPTH, "mirror"),
  ];
});
