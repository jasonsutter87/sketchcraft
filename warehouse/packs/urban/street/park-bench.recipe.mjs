import { assemble } from "../../../kit/model.mjs";

const SEAT_HEIGHT = 0.45;
const BACK_HEIGHT = 0.85;
const DEPTH = 0.6;
const SLAT = { width: 0.085, pitch: 0.105, thickness: 0.03 }; // a board, and the spacing from one to the next
const SEAT_SLATS = 5;
const BACK_SLATS = [0.5, 0.63, 0.76]; // bottom of each back board
const BACK_SLAT_HEIGHT = 0.09;
const LEG = 0.05;
const FRONT_LEG_HEIGHT = 0.62;
const ARM_THICKNESS = 0.04;
const FRAME_INSET = 0.08; // the side frames stand this far in from each end

export const meta = {
  id: "park-bench",
  name: "Park bench",
  category: "Urban",
  pack: "Street",
  tags: ["street", "park", "bench", "seating", "outdoor", "furniture"],
  description: "A slatted wooden park bench with cast-iron side frames and armrests. Seat 45 cm high, back 85 cm, 1.8 m long by default.",
  params: { length: { default: 1.8, min: 1, max: 2.6, unit: "m" } },
  size: (p) => [p.length, DEPTH, BACK_HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a park bench", "a wooden park bench 1.8 m long with a back", "a slatted street bench with iron arms"] },
  short: { params: { length: 1.2 }, requests: ["a small two-seat park bench, 1.2 m", "a short wooden bench with a backrest"] },
  long: { params: { length: 2.4 }, requests: ["a long 2.4 m park bench", "a big slatted bench for a plaza, 2.4 meters"] },
};

export const build = (input) => assemble(meta, input, (k, { length }) => {
  const frontY = -DEPTH / 2 + LEG / 2, backY = DEPTH / 2 - LEG / 2, frameX = length / 2 - FRAME_INSET;
  const seatY = (i) => -DEPTH / 2 + SLAT.width / 2 + i * SLAT.pitch;
  const sideFrame = (side) => k.group("Side frame",
    k.box("Front leg", { at: [side * frameX, frontY, 0], size: [LEG, LEG, FRONT_LEG_HEIGHT], mat: "castIron" }),
    k.box("Back leg", { at: [side * frameX, backY, 0], size: [LEG, LEG, BACK_HEIGHT], mat: "castIron" }),
    k.box("Armrest", { at: [side * frameX, 0, FRONT_LEG_HEIGHT], size: [LEG, DEPTH, ARM_THICKNESS], mat: "castIron" }),
    k.box("Seat rail", { at: [side * frameX, 0, SEAT_HEIGHT - SLAT.thickness - ARM_THICKNESS], size: [LEG, DEPTH - LEG, ARM_THICKNESS], mat: "castIron" }));
  return [
    sideFrame(-1), sideFrame(1),
    k.group("Seat", ...Array.from({ length: SEAT_SLATS }, (_, i) => k.box(`Slat ${i + 1}`, { at: [0, seatY(i), SEAT_HEIGHT - SLAT.thickness], size: [length, SLAT.width, SLAT.thickness], mat: "oak" }))),
    k.group("Back", ...BACK_SLATS.map((z, i) => k.box(`Slat ${i + 1}`, { at: [0, backY, z], size: [length, SLAT.thickness, BACK_SLAT_HEIGHT], mat: "oak" }))),
  ];
});
