import { SHAPE_PARAM, assemble } from "../../../kit/model.mjs";

const WALL = 0.1;
const DEPTH = 0.3; // how far the bowl sinks below the rim
const LOG = { radius: 0.04, fill: 0.8, stack: 2 }; // fill: a log's length as a share of the bowl's width

export const meta = {
  id: "fire-pit",
  name: "Fire pit",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "fire pit", "fire", "patio", "outdoor", "stone"],
  description: "A stone fire pit, round or square: a thick concrete wall around a bowl of glowing embers with a stack of logs. 90 cm across and 40 cm tall by default; for a round one the width is the diameter.",
  params: {
    width: { default: 0.9, min: 0.6, max: 1.5, unit: "m" },
    height: { default: 0.4, min: 0.3, max: 0.6, unit: "m" },
    shape: SHAPE_PARAM,
  },
  size: (p) => [p.width, p.width, p.height],
};

export const variants = {
  default: { params: { shape: "round" }, requests: ["a fire pit", "a round stone fire pit with logs, 90 cm", "a backyard fire pit with glowing embers"] },
  large: { params: { shape: "round", width: 1.2, height: 0.45 }, requests: ["a large 1.2 m fire pit", "a big round fire ring for a patio"] },
  square: { params: { shape: "rect", width: 0.8 }, requests: ["a square fire pit, 80 cm", "a square concrete fire bowl with logs"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, shape }) => {
  const bowl = [{ type: "recess", inset: WALL, depth: DEPTH, floor: "ember" }], floorZ = H - DEPTH, inner = W - 2 * WALL, length = inner * LOG.fill;
  return [
    shape === "round"
      ? k.cyl("Wall", { at: [0, 0, 0], r: W / 2, h: H, mat: "concrete", top: bowl })
      : k.box("Wall", { at: [0, 0, 0], size: [W, W, H], mat: "concrete", top: bowl }),
    k.group("Logs", ...Array.from({ length: LOG.stack }, (_, row) => [-1, 1].map((side) => k.cyl("Log", {
      at: [-length / 2, side * (LOG.radius + 0.005), floorZ + LOG.radius + row * 2 * LOG.radius * 0.9], r: LOG.radius, h: length, axis: "x", mat: "walnut",
    }))).flat()),
  ];
});
