import { assemble } from "../../../kit/model.mjs";
import { UPHOLSTERY_PARAM, WOOD_PARAM } from "../../../kit/fixtures.mjs";

const LEG = { size: 0.05, inset: 0.04 };
const FRAME_THICKNESS = 0.06;
const CUSHION_RISE = 0.02;

export const meta = {
  id: "bench",
  name: "Bench",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "bench", "seating", "upholstered", "end of bed", "furniture"],
  description: "An upholstered bench for the end of a bed or a hallway: a padded seat on a wooden frame and four legs. 1.2 m wide, 40 cm deep and 45 cm tall by default. Choose the wood and the covering.",
  params: {
    width: { default: 1.2, min: 0.6, max: 2, unit: "m" },
    depth: { default: 0.4, min: 0.3, max: 0.55, unit: "m" },
    height: { default: 0.45, min: 0.35, max: 0.55, unit: "m" },
    wood: WOOD_PARAM,
    upholstery: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width, p.depth, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a bench", "an upholstered bench for the end of the bed", "a 1.2 m padded bench with wooden legs"] },
  long: { params: { width: 1.6, wood: "walnut", upholstery: "charcoal" }, requests: ["a long 1.6 m bench for a king bed", "a walnut bench with a grey cushion"] },
  small: { params: { width: 0.8, depth: 0.35, height: 0.42, upholstery: "linen" }, requests: ["a small 80 cm bench", "a compact entryway bench with a cushion"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, depth: D, height: H, wood, upholstery }) => {
  const legH = H - FRAME_THICKNESS - CUSHION_RISE - 0.08, seatZ = legH + FRAME_THICKNESS;
  const positions = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => [sx * (W / 2 - LEG.inset), sy * (D / 2 - LEG.inset)]));
  return [
    k.legs("Legs", { positions, h: legH, size: LEG.size, mat: wood }),
    k.box("Frame", { at: [0, 0, legH], size: [W - 0.02, D - 0.02, FRAME_THICKNESS], mat: wood }),
    k.cushion("Seat", { at: [0, 0, seatZ], size: [W, D, H - seatZ - CUSHION_RISE], mat: upholstery, rise: CUSHION_RISE }),
  ];
});
