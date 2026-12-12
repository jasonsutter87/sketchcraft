import { assemble } from "../../../kit/model.mjs";

const GLAZES = ["paintedWhite", "glazeBlue", "terracotta", "black"];
const BLOSSOMS = ["signalRed", "white", "lampGlow"];
// profiles: stacked slices [height share, start radius, end radius] as shares of the vase's height, bottom to top
const SHAPES = {
  cylinder: [[0.05, 0.17, 0.2], [0.8, 0.2, 0.2], [0.15, 0.2, 0.15]],
  bulb: [[0.05, 0.14, 0.18], [0.4, 0.18, 0.32], [0.3, 0.32, 0.12], [0.25, 0.12, 0.1]],
  bottle: [[0.05, 0.1, 0.12], [0.5, 0.12, 0.17], [0.15, 0.17, 0.05], [0.3, 0.05, 0.05]],
};
const STEM = { radius: 0.004, rises: [0.45, 0.35, 0.4, 0.3, 0.38], ring: 0.025, headRadius: 0.028, headHeight: 0.03, sunk: 0.04 }; // rises: how far each stem stands above the lip, as a share of the vase's height
const maxRadius = (shape, height) => Math.max(...SHAPES[shape].flatMap(([, a, b]) => [a, b])) * height;
const STEM_REACH = STEM.ring + STEM.headRadius;

export const meta = {
  id: "vase",
  name: "Vase",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "vase", "flowers", "ceramic", "table decor", "bouquet"],
  description: "A ceramic vase, a straight cylinder, a round bulb or a narrow-necked bottle, in white, blue, terracotta or black glaze, with a small bunch of flowers if you like. 30 cm tall by default (flowers stand higher).",
  params: {
    shape: { default: "cylinder", options: Object.keys(SHAPES) },
    height: { default: 0.3, min: 0.12, max: 0.7, unit: "m" },
    glaze: { default: "paintedWhite", options: GLAZES },
    flowers: { default: 0, options: [0, 1] },
    blossom: { default: "signalRed", options: BLOSSOMS },
  },
  size: (p) => {
    const w = 2 * Math.max(maxRadius(p.shape, p.height), p.flowers ? STEM_REACH : 0);
    return [w, w, p.height * (1 + p.flowers * Math.max(...STEM.rises)) + p.flowers * STEM.headHeight];
  },
};

export const variants = {
  default: { params: {}, requests: ["a vase", "a tall white cylinder vase", "a 30 cm ceramic vase for the table"] },
  bulb: { params: { shape: "bulb", height: 0.25, glaze: "glazeBlue", flowers: 1 }, requests: ["a round blue vase with flowers", "a bulb vase holding a bunch of red flowers"] },
  bottle: { params: { shape: "bottle", height: 0.4, glaze: "terracotta" }, requests: ["a terracotta bottle vase", "a tall narrow neck vase, 40 cm"] },
};

export const build = (input) => assemble(meta, input, (k, { shape, height, glaze, flowers, blossom }) => {
  let z = 0;
  const body = SHAPES[shape].map(([h, from, to], i) => {
    const part = k.frustum(`Section ${i + 1}`, { at: [0, 0, z], r1: from * height, r2: to * height, h: h * height, mat: glaze });
    z += h * height;
    return part;
  });
  const stems = STEM.rises.map((share, i) => {
    const a = (i * 2 * Math.PI) / STEM.rises.length, x = i ? STEM.ring * Math.cos(a) : 0, y = i ? STEM.ring * Math.sin(a) : 0, rise = share * height;
    return k.group(`Flower ${i + 1}`,
      k.cyl("Stem", { at: [x, y, height - STEM.sunk], r: STEM.radius, h: rise + STEM.sunk, mat: "leaf" }),
      k.frustum("Head", { at: [x, y, height + rise], r1: STEM.radius * 2, r2: STEM.headRadius, h: STEM.headHeight, mat: blossom }));
  });
  return [k.group("Vase", ...body), ...(flowers ? [k.group("Flowers", ...stems)] : [])];
});
