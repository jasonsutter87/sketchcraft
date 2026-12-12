import { assemble } from "../../../kit/model.mjs";

const WIDTH = 0.58;
const DEPTH = 0.6;
const HEIGHT = 0.9;
const LEG = 0.035;
const SEAT = { thickness: 0.025, boards: 4, rise: 0.06 };
const BACK = { boards: 3, bottom: 0.58, pitch: 0.12, height: 0.08, thickness: 0.02 };
const ARM = { height: 0.66, thickness: 0.025, width: 0.05 };
const CUSHION_RISE = 0.02;

export const meta = {
  id: "patio-chair",
  name: "Patio chair",
  category: "Landscape",
  pack: "Backyard",
  tags: ["backyard", "patio", "chair", "outdoor", "seating", "furniture"],
  description: "An outdoor dining chair: an iron frame with a slatted cedar seat and back, with or without armrests and a seat cushion. 58 cm wide, 60 cm deep and 90 cm tall with a seat 45 cm high by default.",
  params: {
    seatHeight: { default: 0.45, min: 0.38, max: 0.5, unit: "m" },
    arms: { default: 1, options: [0, 1] },
    cushion: { default: 1, options: [0, 1] },
  },
  size: (p) => [WIDTH, DEPTH, HEIGHT],
};

export const variants = {
  default: { params: {}, requests: ["a patio chair", "an outdoor dining chair with arms and a cushion", "a slatted garden chair with a seat pad"] },
  armless: { params: { arms: 0, cushion: 0 }, requests: ["a patio chair without arms", "a simple slatted outdoor chair"] },
  low: { params: { seatHeight: 0.4 }, requests: ["a low lounge patio chair with arms", "a relaxed garden chair, 40 cm seat"] },
};

export const build = (input) => assemble(meta, input, (k, { seatHeight, arms, cushion }) => {
  const x = WIDTH / 2 - LEG / 2, y = DEPTH / 2 - LEG / 2, seatZ = seatHeight - SEAT.thickness, boardD = (DEPTH - 2 * LEG) / SEAT.boards;
  const frontH = arms ? ARM.height : seatZ;
  return [
    k.group("Frame",
      ...[-1, 1].map((side) => k.box("Front leg", { at: [side * x, -y, 0], size: [LEG, LEG, frontH], mat: "castIron" })),
      ...[-1, 1].map((side) => k.box("Back leg", { at: [side * x, y, 0], size: [LEG, LEG, HEIGHT], mat: "castIron" })),
      ...[-1, 1].map((side) => k.box("Side rail", { at: [side * x, 0, seatZ - LEG], size: [LEG, DEPTH, LEG], mat: "castIron" }))),
    k.slats("Seat", { at: [0, -DEPTH / 2 + LEG + boardD / 2, seatZ], size: [WIDTH - 2 * LEG, boardD - 0.01, SEAT.thickness], count: SEAT.boards, pitch: [0, boardD, 0], mat: "cedar" }),
    k.slats("Back", { at: [0, y, BACK.bottom], size: [WIDTH - 2 * LEG, BACK.thickness, BACK.height], count: BACK.boards, pitch: [0, 0, BACK.pitch], mat: "cedar" }),
    ...(arms ? [k.group("Arms", ...[-1, 1].map((side) => k.box("Arm", { at: [side * (WIDTH / 2 - ARM.width / 2), 0, ARM.height], size: [ARM.width, DEPTH, ARM.thickness], mat: "cedar" })))] : []),
    ...(cushion ? [k.cushion("Cushion", { at: [0, 0, seatHeight], size: [WIDTH - 2 * LEG - 0.02, DEPTH - 0.14, SEAT.rise - CUSHION_RISE], mat: "sage", rise: CUSHION_RISE })] : []),
  ];
});
