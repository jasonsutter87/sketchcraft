import { assemble } from "../../../kit/model.mjs";

const BOARD = 0.02;
const BACK = 0.008;
const KICK = 0.06; // the lowest shelf stands this far off the floor

export const meta = {
  id: "bookshelf",
  name: "Bookshelf",
  category: "Interior design",
  pack: "Living room",
  tags: ["living room", "bookshelf", "bookcase", "shelves", "storage", "furniture"],
  description: "An open pine bookcase: two sides, a back panel and evenly spaced shelves, the top shelf closing the top. 80 cm wide, 30 cm deep and 1.8 m tall with five shelves by default.",
  params: {
    width: { default: 0.8, min: 0.4, max: 1.6, unit: "m" },
    depth: { default: 0.3, min: 0.2, max: 0.45, unit: "m" },
    height: { default: 1.8, min: 0.7, max: 2.4, unit: "m" },
    shelves: { default: 5, min: 2, max: 8, unit: "count" },
  },
  size: (p) => [p.width, p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a bookshelf", "a 1.8 m tall bookcase with five shelves", "an open pine bookcase"] },
  wide: { params: { width: 1.2, height: 2.1, shelves: 6 }, requests: ["a wide 1.2 m bookcase, 2.1 m tall", "a big six shelf bookshelf"] },
  low: { params: { height: 0.9, shelves: 3 }, requests: ["a low 90 cm bookshelf", "a short three shelf bookcase"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H, shelves }) => {
  const inner = W - 2 * BOARD, pitch = (H - KICK - BOARD) / (shelves - 1);
  return [
    k.group("Sides", ...[-1, 1].map((side) => k.box("Side", { at: [side * (W / 2 - BOARD / 2), 0, 0], size: [BOARD, D, H], mat: "pine" }))),
    k.box("Back", { at: [0, D / 2 - BACK / 2, KICK], size: [inner, BACK, H - KICK], mat: "pine" }),
    k.slats("Shelves", { at: [0, -BACK / 2, KICK], size: [inner, D - BACK, BOARD], count: shelves, pitch: [0, 0, pitch], mat: "pine" }),
  ];
});
