import { assemble } from "../../../kit/model.mjs";
import { HANDLE_PROTRUSION } from "../../../kit/shapes.mjs";

const TOE_KICK = { height: 0.1, setback: 0.05 };
const DOOR = { thickness: 0.02, gap: 0.004, margin: 0.015, split: 0.62 }; // split: the lower door's share of the height
const SHELF_THICKNESS = 0.02;
const SHELF_COUNT = 3;

export const meta = {
  id: "linen-cabinet",
  name: "Linen cabinet",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "cabinet", "linen", "storage", "tall", "furniture"],
  description: "A tall freestanding bathroom linen cabinet: a white box on a toe kick with a short lower door and a tall upper door, and three shelves behind them. 50 cm wide, 35 cm deep and 1.8 m tall by default.",
  params: {
    width: { default: 0.5, min: 0.3, max: 0.9, unit: "m" },
    depth: { default: 0.35, min: 0.25, max: 0.5, unit: "m" },
    height: { default: 1.8, min: 1.2, max: 2.1, unit: "m" },
  },
  size: (p) => [p.width, p.depth + HANDLE_PROTRUSION, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a bathroom linen cabinet", "a tall white linen cabinet, 1.8 m", "a narrow bathroom storage tower with two doors"] },
  slim: { params: { width: 0.35, depth: 0.3 }, requests: ["a slim 35 cm linen cabinet", "a narrow tall bathroom cabinet"] },
  wide: { params: { width: 0.7, height: 1.6 }, requests: ["a wide 70 cm linen cabinet, 1.6 m tall", "a big bathroom storage cabinet with two doors"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H }) => {
  const boxZ = TOE_KICK.height, boxH = H - TOE_KICK.height, frontY = -D / 2 + DOOR.thickness; // the doors sit in the front, flush with the box
  const doorW = W - 2 * DOOR.margin, doorZ0 = boxZ + DOOR.margin, doorSpan = boxH - 2 * DOOR.margin;
  const lowerH = doorSpan * DOOR.split - DOOR.gap / 2, upperH = doorSpan - lowerH - DOOR.gap;
  const door = (name, z, h, handleMat = "chrome") => k.door(name, { at: [0, frontY - DOOR.thickness / 2, z], w: doorW, h, t: DOOR.thickness, mat: "paintedWhite", handleSide: "right", handleMat });
  const shelfStep = boxH / (SHELF_COUNT + 1);
  return [
    k.box("Toe kick", { at: [0, TOE_KICK.setback / 2, 0], size: [W - 0.04, D - TOE_KICK.setback, TOE_KICK.height], mat: "castIron" }),
    k.box("Box", { at: [0, 0, boxZ], size: [W, D, boxH], mat: "paintedWhite" }),
    k.group("Shelves", ...Array.from({ length: SHELF_COUNT }, (_, i) => k.box(`Shelf ${i + 1}`, { at: [0, DOOR.thickness / 2, boxZ + (i + 1) * shelfStep], size: [W - 0.04, D - DOOR.thickness, SHELF_THICKNESS], mat: "oak" }))),
    k.group("Doors", door("Lower door", doorZ0, lowerH), door("Upper door", doorZ0 + lowerH + DOOR.gap, upperH)),
  ];
});
