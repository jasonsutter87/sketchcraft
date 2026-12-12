import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, chest, chestSize } from "../../../kit/fixtures.mjs";

const TOE = 0.06;
const DOOR_TARGET_WIDTH = 0.6;
const DRAWER_ROW_SHARE = 0.2; // of the front, when there are base drawers

export const meta = {
  id: "wardrobe",
  name: "Wardrobe",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "wardrobe", "closet", "armoire", "storage", "furniture"],
  description: "A freestanding wardrobe: a tall case on a toe kick with a pair of full-height doors above two base drawers and a slab top. 1.2 m wide, 60 cm deep and 2 m tall by default. Choose the wood.",
  params: {
    width: { default: 1.2, min: 0.8, max: 2.4, unit: "m" },
    depth: { default: 0.6, min: 0.5, max: 0.7, unit: "m" },
    height: { default: 2, min: 1.6, max: 2.4, unit: "m" },
    drawers: { default: 2, min: 0, max: 3, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => chestSize(p.width, p.depth, p.height),
};

export const variants = {
  default: { params: {}, requests: ["a wardrobe", "a 1.2 m wardrobe with doors and two drawers", "a freestanding bedroom closet"] },
  compact: { params: { width: 0.9, height: 1.8, drawers: 0, wood: "paintedWhite" }, requests: ["a small white wardrobe, 90 cm", "a compact two door closet"] },
  triple: { params: { width: 1.8, drawers: 3, wood: "walnut" }, requests: ["a wide three door wardrobe, 1.8 m", "a big walnut wardrobe with drawers"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height, drawers, wood }) => {
  const doors = Math.max(2, Math.round(width / DOOR_TARGET_WIDTH));
  const rows = [...(drawers ? [{ type: "drawers", share: DRAWER_ROW_SHARE, count: drawers, columns: 1 }] : []), { type: "doors", share: 1 - (drawers ? DRAWER_ROW_SHARE : 0), count: doors }];
  return chest(k, { w: width, d: depth, h: height, toe: TOE, wood, rows });
});
