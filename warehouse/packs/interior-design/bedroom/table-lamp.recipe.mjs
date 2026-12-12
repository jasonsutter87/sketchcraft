import { assemble } from "../../../kit/model.mjs";
import { lamp } from "../../../kit/fixtures.mjs";

const FOOT_RADIUS = 0.08;
const FOOT_HEIGHT = 0.18;

export const meta = {
  id: "table-lamp",
  name: "Table lamp",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "lamp", "table lamp", "bedside lamp", "lighting", "decor"],
  description: "A bedside table lamp: a round porcelain base, a slim brass stem and a tapered linen shade. 55 cm tall with a 30 cm shade by default.",
  params: {
    height: { default: 0.55, min: 0.3, max: 0.8, unit: "m" },
    shadeRadius: { default: 0.15, min: 0.1, max: 0.25, unit: "m" },
  },
  size: (p) => [2 * Math.max(FOOT_RADIUS, p.shadeRadius), 2 * Math.max(FOOT_RADIUS, p.shadeRadius), p.height],
};

export const variants = {
  default: { params: {}, requests: ["a table lamp", "a bedside lamp with a shade", "a 55 cm table lamp"] },
  tall: { params: { height: 0.72, shadeRadius: 0.19 }, requests: ["a tall table lamp, 72 cm", "a big living room table lamp with a wide shade"] },
  desk: { params: { height: 0.4, shadeRadius: 0.11 }, requests: ["a small desk lamp, 40 cm", "a little accent lamp with a narrow shade"] },
};

export const build = (input) => assemble(meta, input, (k, { height, shadeRadius }) => [
  lamp(k, { at: [0, 0, 0], height, footRadius: FOOT_RADIUS, footHeight: Math.min(FOOT_HEIGHT, height * 0.4), shadeRadius, shadeHeight: height * 0.36, footMat: "porcelain" }),
]);
