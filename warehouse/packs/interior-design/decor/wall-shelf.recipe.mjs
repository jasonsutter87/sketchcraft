import { assemble } from "../../../kit/model.mjs";

const BOARD_THICKNESS = 0.04;
const TIER_PITCH = 0.35;
const BRACKET = { drop: 0.15, width: 0.02, thickness: 0.02, fromEnd: 0.05 };
const BOOKS = [[0.22, 0.03, "terracotta"], [0.2, 0.025, "sage"], [0.24, 0.03, "charcoal"]]; // [height, thickness, colour]
const BOOK_DEPTH = 0.15;
const VASE = { radius: 0.04, height: 0.18 };

export const meta = {
  id: "wall-shelf",
  name: "Wall shelf",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "shelf", "wall shelf", "floating shelf", "display", "wall"],
  description: "A floating wall shelf, one or several stacked tiers, with steel brackets or hidden fixings and a few books and a vase on it. 80 x 20 cm by default, hung with its bottom edge 1.2 m up. The back is flat against the wall plane (y = 0).",
  params: {
    width: { default: 0.8, min: 0.5, max: 2, unit: "m" },
    depth: { default: 0.2, min: 0.12, max: 0.35, unit: "m" },
    tiers: { default: 1, min: 1, max: 3, unit: "count" },
    brackets: { default: 0, options: [0, 1] },
    styled: { default: 1, options: [0, 1] },
  },
  size: (p) => [p.width, p.depth, (p.tiers - 1) * TIER_PITCH + BOARD_THICKNESS + p.brackets * BRACKET.drop + p.styled * VASE.height],
};

export const variants = {
  default: { params: {}, requests: ["a wall shelf", "a floating shelf 80 cm wide with books", "a decorative wall shelf with a vase"] },
  bracketed: { params: { brackets: 1, width: 1.2, depth: 0.25 }, requests: ["a wall shelf on steel brackets, 1.2 m", "a long bracketed shelf for the study"] },
  stacked: { params: { tiers: 3, width: 0.6, styled: 0 }, requests: ["three stacked floating shelves", "a column of three empty wall shelves"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, tiers, brackets, styled }) => {
  const baseZ = 1.2 + brackets * BRACKET.drop;
  const tier = (t) => {
    const z = baseZ + t * TIER_PITCH, top = z + BOARD_THICKNESS;
    let bookZ = top;
    const books = BOOKS.map(([h, th, mat], i) => { const b = k.box(`Book ${i + 1}`, { at: [-W / 2 + 0.2, -D / 2, bookZ], size: [h, BOOK_DEPTH, th], mat }); bookZ += th; return b; });
    return k.group(`Tier ${t + 1}`,
      k.box("Board", { at: [0, -D / 2, z], size: [W, D, BOARD_THICKNESS], mat: "oak" }),
      ...(brackets ? [-1, 1].map((s) => k.beam("Bracket", { c: s * (W / 2 - BRACKET.fromEnd), width: BRACKET.width, from: [0, z - BRACKET.drop], to: [-D + 0.02, z], t: BRACKET.thickness, mat: "black" })) : []),
      ...(styled ? [...books, k.cyl("Vase", { at: [W / 2 - 0.15, -D / 2, top], r: VASE.radius, h: VASE.height, mat: "glazeBlue" })] : []));
  };
  return Array.from({ length: tiers }, (_, t) => tier(t));
});
