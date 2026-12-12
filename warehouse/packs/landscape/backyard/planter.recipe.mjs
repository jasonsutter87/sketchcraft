import { assemble } from "../../../kit/model.mjs";

const RIM = { height: 0.04, overhang: 0.012, soilDepth: 0.035 };
const PLANT = { height: 0.26, radius: 0.16, tiers: [{ share: 0.55, from: 1, to: 0.8 }, { share: 0.45, from: 0.8, to: 0.3 }] }; // two leafy tiers; radii as shares of the plant's
const TROUGH_PLANTS = 3;

export const meta = {
  id: "planter",
  name: "Planter",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "planter", "pot", "garden", "plant", "terracotta"],
  description: "A terracotta planter pot, round or a long rectangular trough, with a rim, soil and a leafy plant. 40 cm across and 40 cm tall (plus a 32 cm plant) by default; for a round one the width is the diameter.",
  params: {
    width: { default: 0.4, min: 0.2, max: 1.4, unit: "m" },
    depth: { default: 0.3, min: 0.2, max: 0.5, unit: "m" },
    height: { default: 0.4, min: 0.2, max: 0.8, unit: "m" },
    shape: { default: "round", options: ["round", "rect"] },
    plant: { default: 1, options: [0, 1] },
  },
  size: (p) => [p.width + 2 * RIM.overhang, (p.shape === "round" ? p.width : p.depth) + 2 * RIM.overhang, p.height + p.plant * PLANT.height],
};

export const variants = {
  default: { params: {}, requests: ["a planter", "a round terracotta flower pot with a plant", "a 40 cm garden planter pot"] },
  large: { params: { width: 0.6, height: 0.55 }, requests: ["a large 60 cm terracotta planter", "a big garden pot with a shrub"] },
  trough: { params: { shape: "rect", width: 1, depth: 0.28, height: 0.3 }, requests: ["a long rectangular planter trough, 1 m", "a window box style planter with three plants"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth, height: H, shape, plant }) => {
  const round = shape === "round", D = round ? W : depth, bodyH = H - RIM.height, o = RIM.overhang;
  const soil = [{ type: "recess", inset: o + 0.03, depth: RIM.soilDepth, floor: "soil" }];
  const plants = round ? [[0, 0, PLANT.radius]] : Array.from({ length: TROUGH_PLANTS }, (_, i) => [((i + 0.5) / TROUGH_PLANTS - 0.5) * (W - 0.1), 0, Math.min(PLANT.radius, W / TROUGH_PLANTS / 2 - 0.02)]);
  const bush = (name, [x, y, z], r) => k.group(name, ...PLANT.tiers.map((tier, i) => k.frustum(`Tier ${i + 1}`, {
    at: [x, y, z + (PLANT.height + RIM.soilDepth) * PLANT.tiers.slice(0, i).reduce((sum, t) => sum + t.share, 0)], r1: r * tier.from, r2: r * tier.to, h: (PLANT.height + RIM.soilDepth) * tier.share, mat: "leaf",
  })));
  return [
    round
      ? k.group("Pot", k.cyl("Body", { at: [0, 0, 0], r: W / 2, h: bodyH, mat: "terracotta" }), k.cyl("Rim", { at: [0, 0, bodyH], r: W / 2 + o, h: RIM.height, mat: "terracotta", top: soil }))
      : k.group("Pot", k.box("Body", { at: [0, 0, 0], size: [W, D, bodyH], mat: "terracotta" }), k.box("Rim", { at: [0, 0, bodyH], size: [W + 2 * o, D + 2 * o, RIM.height], mat: "terracotta", top: soil })),
    ...(plant ? [k.group("Plants", ...plants.map(([x, y, r], i) => bush(`Plant ${i + 1}`, [x, y, H - RIM.soilDepth], r)))] : []),
  ];
});
