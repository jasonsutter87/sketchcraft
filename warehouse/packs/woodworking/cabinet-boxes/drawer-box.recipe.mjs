import { assemble } from "../../../kit/model.mjs";

const SIDE = 0.012; // 1/2 in baltic birch
const BOTTOM = 0.006; // 1/4 in plywood, riding in a groove
const GROOVE = { height: 0.01, depth: 0.006 };

export const meta = {
  id: "drawer-box",
  name: "Drawer box",
  category: "Woodworking",
  pack: "Cabinet boxes",
  tags: ["woodworking", "drawer", "drawer box", "joinery", "plywood", "cabinet"],
  description: "A drawer box: a front and back with a side at each end and a 1/4 in bottom riding in a groove, in 1/2 in birch. 50 cm wide, 50 cm deep and 10 cm tall by default (a 60 cm cabinet takes a 50 cm drawer).",
  params: {
    width: { default: 0.5, min: 0.25, max: 1, unit: "m" },
    depth: { default: 0.5, min: 0.25, max: 0.6, unit: "m" },
    height: { default: 0.1, min: 0.07, max: 0.3, unit: "m" },
  },
  size: (p) => [p.width, p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a drawer box", "a 50 cm plywood drawer box", "a birch drawer box for a base cabinet"] },
  deep: { params: { height: 0.2 }, requests: ["a deep 20 cm pot drawer box", "a tall plywood drawer box"] },
  wide: { params: { width: 0.85, depth: 0.45, height: 0.08 }, requests: ["a wide 85 cm utensil drawer box", "a shallow wide drawer box"] },
};

export const build = (input) => assemble(meta, input, (k, { width, depth, height }) => [
  k.group("Front and back", ...[-1, 1].map((s) => k.box(s < 0 ? "Front" : "Back", { at: [0, s * (depth / 2 - SIDE / 2), 0], size: [width, SIDE, height], mat: "birchPly" }))),
  k.group("Sides", ...[-1, 1].map((s) => k.box("Side", { at: [s * (width / 2 - SIDE / 2), 0, 0], size: [SIDE, depth - 2 * SIDE, height], mat: "birchPly" }))),
  k.box("Bottom", { at: [0, 0, GROOVE.height], size: [width - 2 * (SIDE - GROOVE.depth), depth - 2 * (SIDE - GROOVE.depth), BOTTOM], mat: "hardboard" }),
]);
