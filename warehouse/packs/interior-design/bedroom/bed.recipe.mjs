import { assemble } from "../../../kit/model.mjs";
import { UPHOLSTERY_PARAM, WOOD_PARAM } from "../../../kit/fixtures.mjs";
import { MATTRESS } from "../../../kit/dimensions.mjs";

const RAIL = 0.05; // side rails
const HEAD_THICKNESS = 0.07;
const FOOT_THICKNESS = 0.05;
const FOOT_HEIGHT = 0.12; // the feet: the frame stands this far off the floor
const FRAME_TOP = 0.32;
const PLATFORM_TOP = 0.3; // the slatted base the mattress lies on
const FOOTBOARD_TOP = 0.55;
const MATTRESS_THICKNESS = 0.23;
const CUSHION_RISE = 0.02;
const PILLOW = { depth: 0.38, thickness: 0.12, gap: 0.04, maxWidth: 0.7, fromHead: 0.08 };
const DUVET = { thickness: 0.04, share: 0.65, fromFoot: 0.03 }; // share of the mattress length it covers
const SIZES = Object.fromEntries(Object.entries(MATTRESS).map(([name, [width, length]]) => [name, { width, length }]));

export const meta = {
  id: "bed",
  name: "Bed",
  category: "Interior design",
  pack: "Bedroom",
  tags: ["bedroom", "bed", "mattress", "headboard", "furniture", "sleeping"],
  description: "A bed: a wooden frame with a tall upholstered headboard and a low footboard, a mattress, pillows and a duvet folded over the lower two thirds. Queen by default, a 1.52 x 2.03 m mattress (twin 0.97 x 1.9, full 1.37 x 1.9 and king 1.93 x 2.03 are variants); the headboard stands 1.15 m.",
  params: {
    width: { default: MATTRESS.queen[0], min: 0.9, max: 2.1, unit: "m" },
    length: { default: MATTRESS.queen[1], min: 1.8, max: 2.2, unit: "m" },
    headboard: { default: 1.15, min: 0.8, max: 1.6, unit: "m" },
    pillows: { default: 2, min: 0, max: 4, unit: "count" },
    wood: WOOD_PARAM,
    upholstery: UPHOLSTERY_PARAM,
  },
  size: (p) => [p.width + 2 * RAIL, p.length + HEAD_THICKNESS + FOOT_THICKNESS, p.headboard],
};

export const variants = {
  default: { params: {}, requests: ["a queen bed", "a bed with a headboard, mattress and pillows", "a queen size bed frame, 1.52 by 2.03 m"] },
  twin: { params: { width: SIZES.twin.width, length: SIZES.twin.length, pillows: 1, headboard: 1 }, requests: ["a twin bed", "a single bed with one pillow", "a 97 cm wide twin bed frame"] },
  full: { params: { width: SIZES.full.width, length: SIZES.full.length }, requests: ["a full size bed", "a double bed, 1.37 m wide"] },
  king: { params: { width: SIZES.king.width, length: SIZES.king.length, headboard: 1.25, wood: "walnut", upholstery: "charcoal" }, requests: ["a king size bed", "a king bed with a walnut frame and a tall headboard", "a 1.93 m wide king bed"] },
};

export const build = (input) => assemble(meta, input, (k, { width: W, length: L, headboard, pillows, wood, upholstery }) => {
  const frameW = W + 2 * RAIL, frameL = L + HEAD_THICKNESS + FOOT_THICKNESS;
  const footY = -frameL / 2 + FOOT_THICKNESS / 2, headY = frameL / 2 - HEAD_THICKNESS / 2;
  const mattressY0 = -frameL / 2 + FOOT_THICKNESS, mattressY1 = frameL / 2 - HEAD_THICKNESS, mattressTop = PLATFORM_TOP + MATTRESS_THICKNESS + CUSHION_RISE;
  const pillowW = Math.min(PILLOW.maxWidth, (W - PILLOW.gap * (pillows + 1)) / Math.max(pillows, 1));
  const pillowX = (i) => (i - (pillows - 1) / 2) * (pillowW + PILLOW.gap);
  const duvetL = L * DUVET.share, corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  return [
    k.group("Frame",
      k.legs("Feet", { positions: corners.map(([sx, sy]) => [sx * (frameW / 2 - RAIL), sy * (frameL / 2 - RAIL)]), h: FOOT_HEIGHT, size: 2 * RAIL * 0.9, mat: wood }),
      k.group("Rails", ...[-1, 1].map((side) => k.box("Rail", { at: [side * (W / 2 + RAIL / 2), (mattressY0 + mattressY1) / 2, FOOT_HEIGHT], size: [RAIL, mattressY1 - mattressY0, FRAME_TOP - FOOT_HEIGHT], mat: wood }))),
      k.box("Platform", { at: [0, (mattressY0 + mattressY1) / 2, FOOT_HEIGHT], size: [W, mattressY1 - mattressY0, PLATFORM_TOP - FOOT_HEIGHT], mat: wood }),
      k.box("Footboard", { at: [0, footY, FOOT_HEIGHT], size: [frameW, FOOT_THICKNESS, FOOTBOARD_TOP - FOOT_HEIGHT], mat: wood })),
    k.cushion("Headboard", { at: [0, headY, FOOT_HEIGHT], size: [frameW, HEAD_THICKNESS, headboard - FOOT_HEIGHT - CUSHION_RISE], mat: upholstery, rise: CUSHION_RISE }),
    k.cushion("Mattress", { at: [0, (mattressY0 + mattressY1) / 2, PLATFORM_TOP], size: [W, mattressY1 - mattressY0, MATTRESS_THICKNESS], mat: "white", rise: CUSHION_RISE }),
    k.group("Pillows", ...Array.from({ length: pillows }, (_, i) => k.cushion(`Pillow ${i + 1}`, { at: [pillowX(i), mattressY1 - PILLOW.fromHead - PILLOW.depth / 2, mattressTop], size: [pillowW, PILLOW.depth, PILLOW.thickness], mat: "linen", inset: 0.03, rise: CUSHION_RISE }))),
    k.cushion("Duvet", { at: [0, mattressY0 + DUVET.fromFoot + duvetL / 2, mattressTop], size: [W - 0.02, duvetL, DUVET.thickness], mat: "sage", inset: 0.05, rise: CUSHION_RISE }),
  ];
});
