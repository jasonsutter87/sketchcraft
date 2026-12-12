import { assemble } from "../../../kit/model.mjs";
import { lamp } from "../../../kit/fixtures.mjs";

const FOOT_RADIUS = 0.15;

export const meta = {
  id: "floor-lamp",
  name: "Floor lamp",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "lamp", "floor lamp", "lighting", "decor", "furniture"],
  description: "A standing floor lamp: a round iron foot, a slim brass pole and a tapered linen shade. 1.6 m tall with a 40 cm shade by default.",
  params: {
    height: { default: 1.6, min: 1.2, max: 1.9, unit: "m" },
    shadeRadius: { default: 0.2, min: 0.12, max: 0.3, unit: "m" },
  },
  size: (p) => [Math.max(2 * FOOT_RADIUS, 2 * p.shadeRadius), Math.max(2 * FOOT_RADIUS, 2 * p.shadeRadius), p.height],
};

export const variants = {
  default: { params: {}, requests: ["a floor lamp", "a 1.6 m standing lamp with a shade", "a brass floor lamp for the living room"] },
  tall: { params: { height: 1.85, shadeRadius: 0.24 }, requests: ["a tall floor lamp, 1.85 m", "a big standing lamp with a wide shade"] },
  reading: { params: { height: 1.3, shadeRadius: 0.14 }, requests: ["a small reading lamp for beside a chair, 1.3 m", "a short floor lamp with a narrow shade"] },
};

export const build = (input) => assemble(meta, input, (k, { height, shadeRadius }) => [
  lamp(k, { at: [0, 0, 0], height, footRadius: FOOT_RADIUS, shadeRadius, shadeHeight: height * 0.16 }),
]);
