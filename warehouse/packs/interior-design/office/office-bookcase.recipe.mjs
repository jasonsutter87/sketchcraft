import { assemble } from "../../../kit/model.mjs";
import { WOOD_PARAM, cabinet } from "../../../kit/fixtures.mjs";
import { HANDLE_PROTRUSION } from "../../../kit/shapes.mjs";

const BOARD = 0.02;
const BACK = 0.008;
const LOWER_HEIGHT = 0.7;
const DOOR_TARGET_WIDTH = 0.45;
const DEPTH = 0.35;
const KICK = 0.06;

export const meta = {
  id: "office-bookcase",
  name: "Office bookcase",
  category: "Interior design",
  pack: "Office",
  tags: ["office", "bookcase", "storage", "shelves", "cabinet", "furniture"],
  description: "An office bookcase: closed doors on the lower 70 cm for files and supplies and open adjustable shelves above, in a solid box with a back panel. 90 cm wide, 35 cm deep and 1.8 m tall by default. Choose the wood.",
  params: {
    width: { default: 0.9, min: 0.6, max: 1.5, unit: "m" },
    height: { default: 1.8, min: 1.2, max: 2.2, unit: "m" },
    shelves: { default: 3, min: 2, max: 6, unit: "count" },
    wood: WOOD_PARAM,
  },
  size: (p) => [p.width, DEPTH + HANDLE_PROTRUSION, p.height],
};

export const variants = {
  default: { params: {}, requests: ["an office bookcase", "a 1.8 m bookcase with doors below and shelves above", "a bookcase with a cupboard base for the office"] },
  wide: { params: { width: 1.3, height: 2, shelves: 4, wood: "walnut" }, requests: ["a wide 1.3 m walnut bookcase", "a tall office bookcase with a double door base"] },
  low: { params: { width: 0.8, height: 1.2, shelves: 2, wood: "paintedWhite" }, requests: ["a low white 1.2 m bookcase", "a short office bookcase with cupboards"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, height: H, shelves, wood }) => {
  const upperH = H - LOWER_HEIGHT, inner = W - 2 * BOARD, pitch = (upperH - BOARD) / shelves;
  return [
    cabinet(k, { name: "Lower cabinet", at: [0, 0, 0], w: W, d: DEPTH, h: LOWER_HEIGHT, toe: KICK, rows: [{ type: "doors", share: 1, count: Math.max(1, Math.round(W / DOOR_TARGET_WIDTH)) }], mat: wood, frontMat: wood }),
    k.group("Sides", ...[-1, 1].map((s) => k.box("Side", { at: [s * (W / 2 - BOARD / 2), 0, LOWER_HEIGHT], size: [BOARD, DEPTH, upperH], mat: wood }))),
    k.box("Back", { at: [0, DEPTH / 2 - BACK / 2, LOWER_HEIGHT], size: [inner, BACK, upperH], mat: wood }),
    k.slats("Shelves", { at: [0, -BACK / 2, LOWER_HEIGHT + pitch - BOARD / 2], size: [inner, DEPTH - BACK, BOARD], count: shelves, pitch: [0, 0, pitch], mat: wood }),
  ];
});
