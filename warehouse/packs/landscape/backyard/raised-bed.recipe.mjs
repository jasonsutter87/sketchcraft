import { assemble } from "../../../kit/model.mjs";
import { OUTDOOR_WOOD_PARAM } from "../../../kit/fixtures.mjs";

const PLANK = { height: 0.15, thickness: 0.035 };
const SOIL_BELOW_RIM = 0.04;
const PLANT = { radius: 0.07, topRadius: 0.02, height: 0.16, spacing: 0.4 };

export const meta = {
  id: "raised-bed",
  name: "Raised garden bed",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "garden", "raised bed", "planter", "vegetables", "soil"],
  description: "A raised vegetable bed: a rectangular frame of stacked timber planks filled with soil, with a grid of seedlings. 1.2 x 2.4 m (a 4 x 8 ft bed) and 30 cm tall, two planks high, by default.",
  params: {
    length: { default: 2.4, min: 0.6, max: 3.6, unit: "m" },
    width: { default: 1.2, min: 0.6, max: 1.5, unit: "m" },
    height: { default: 0.3, min: 0.15, max: 0.9, unit: "m" },
    plants: { default: 1, options: [0, 1] },
    wood: OUTDOOR_WOOD_PARAM,
  },
  size: (p) => [p.length, p.width, p.height + p.plants * (PLANT.height - SOIL_BELOW_RIM)],
};

export const variants = {
  default: { params: {}, requests: ["a raised garden bed", "a 4 by 8 foot raised vegetable bed", "a timber planter box for vegetables, 2.4 m long"] },
  square: { params: { length: 1.2, width: 1.2 }, requests: ["a 1.2 m square raised bed", "a small square vegetable bed"] },
  tall: { params: { length: 1.8, width: 0.9, height: 0.6 }, requests: ["a tall raised bed, 60 cm high", "a waist-high garden bed that is easy on the back"] },
};

export const build = (input) => assemble(meta, input, (k, { length: L, width: W, height: H, plants, wood }) => {
  const courses = Math.max(1, Math.round(H / PLANK.height)), plankH = H / courses, t = PLANK.thickness;
  const side = (name, at, size) => k.slats(name, { at, size, count: courses, pitch: [0, 0, plankH], mat: wood });
  const soilTop = H - SOIL_BELOW_RIM, cols = Math.max(1, Math.floor((L - 2 * t) / PLANT.spacing)), rows = Math.max(1, Math.floor((W - 2 * t) / PLANT.spacing));
  const plantAt = (i, j) => [-((cols - 1) / 2) * PLANT.spacing + i * PLANT.spacing, -((rows - 1) / 2) * PLANT.spacing + j * PLANT.spacing];
  return [
    k.group("Frame",
      side("Front", [0, -W / 2 + t / 2, 0], [L, t, plankH]), side("Back", [0, W / 2 - t / 2, 0], [L, t, plankH]),
      side("Left", [-L / 2 + t / 2, 0, 0], [t, W - 2 * t, plankH]), side("Right", [L / 2 - t / 2, 0, 0], [t, W - 2 * t, plankH])),
    k.box("Soil", { at: [0, 0, 0], size: [L - 2 * t, W - 2 * t, soilTop], mat: "soil" }),
    ...(plants ? [k.group("Seedlings", ...Array.from({ length: cols * rows }, (_, n) => {
      const [x, y] = plantAt(n % cols, Math.floor(n / cols));
      return k.frustum(`Seedling ${n + 1}`, { at: [x, y, soilTop], r1: PLANT.radius, r2: PLANT.topRadius, h: PLANT.height, mat: "leaf" });
    }))] : []),
  ];
});
