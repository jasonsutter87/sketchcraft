import { assemble } from "../../../kit/model.mjs";
import { chest, chestSize } from "../../../kit/fixtures.mjs";

const LEG_HEIGHT = 0.15;
const DOOR_TARGET_WIDTH = 0.5;

export const meta = {
  id: "tv-stand",
  name: "TV stand",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "tv stand", "media console", "cabinet", "storage", "furniture"],
  description: "A low walnut media console for a television: a cabinet with a door for every half metre, a slab top and four short legs. 1.6 m wide, 40 cm deep and 50 cm tall by default.",
  params: {
    width: { default: 1.6, min: 1, max: 2.4, unit: "m" },
    depth: { default: 0.4, min: 0.3, max: 0.55, unit: "m" },
    height: { default: 0.5, min: 0.35, max: 0.7, unit: "m" },
  },
  size: (p) => chestSize(p.width, p.depth, p.height),
};

export const variants = {
  default: { params: {}, requests: ["a TV stand", "a 1.6 m media console with doors", "a low walnut cabinet for a television"] },
  compact: { params: { width: 1.1, depth: 0.35 }, requests: ["a small 1.1 m TV stand", "a compact media unit for a bedroom"] },
  wide: { params: { width: 2.1, height: 0.55 }, requests: ["a wide 2.1 m TV console", "a long media cabinet for a big TV"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height }) => chest(k, {
  w: width, d: depth, h: height, legHeight: LEG_HEIGHT, wood: "walnut", rows: [{ type: "doors", share: 1, count: Math.max(2, Math.round(width / DOOR_TARGET_WIDTH)) }],
}));
