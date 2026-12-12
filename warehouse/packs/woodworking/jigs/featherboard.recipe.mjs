import { assemble } from "../../../kit/model.mjs";
import { BOARD } from "../../../kit/dimensions.mjs";

const FINGER = { length: 0.07, slant: 35, kerf: 0.003 }; // degrees from square
const BODY = { width: 0.04, slotWidth: 0.014, slotLength: 0.07 };
const KNOB = { radius: 0.016, height: 0.02 };
const SLANT = FINGER.length * Math.tan((FINGER.slant * Math.PI) / 180); // how far a finger's tip leans from its root
const SLOTS_PER_BOARD = 2;

export const meta = {
  id: "featherboard",
  name: "Featherboard",
  category: "Woodworking",
  pack: "Jigs",
  tags: ["woodworking", "jig", "featherboard", "table saw", "router table", "safety", "shop"],
  description: "A featherboard: a board with slanted, springy fingers cut into its end that press stock against the fence, held by two knobs through slots. Table saw and router table safety. 7 fingers by default, 29 cm long.",
  params: {
    fingers: { default: 7, min: 4, max: 14 },
    length: { default: 0.25, min: 0.15, max: 0.5, unit: "m" },
  },
  size: (p) => [p.length + SLANT, FINGER.length + BODY.width, BOARD.thin + KNOB.height],
};

export const variants = {
  default: { params: {}, requests: ["a featherboard", "a table saw featherboard", "a woodworking featherboard with seven fingers"] },
  long: { params: { fingers: 11, length: 0.4 }, requests: ["a long featherboard with 11 fingers", "a wide router table featherboard"] },
  fine: { params: { fingers: 12, length: 0.25 }, requests: ["a fine featherboard with twelve thin fingers", "a close-fingered featherboard"] },
};

export const build = (input) => assemble(meta, input, (k, { fingers, length }) => {
  const { kerf } = FINGER, finger = (length - (fingers - 1) * kerf) / fingers, pitch = finger + kerf;
  const bodyY = FINGER.length + BODY.width / 2, slotY = (BODY.width - BODY.slotWidth) / 2;
  const slotXs = Array.from({ length: SLOTS_PER_BOARD }, (_, i) => length * (0.2 + 0.4 * i));
  const slotCut = (x) => ({ u: [x, x + BODY.slotLength], v: [slotY, slotY + BODY.slotWidth], depth: BOARD.thin });
  return [
    k.relief("Body", { at: [length / 2, bodyY, 0], size: [length, BODY.width, BOARD.thin], face: "top", mat: "oak", cuts: slotXs.map(slotCut) }),
    k.group("Fingers", ...Array.from({ length: fingers }, (_, i) => {
      const x = i * pitch;
      return k.plan(`Finger ${i + 1}`, { points: [[x + SLANT, 0], [x + SLANT + finger, 0], [x + finger, FINGER.length], [x, FINGER.length]], h: BOARD.thin, mat: "oak" });
    })),
    k.group("Knobs", ...slotXs.map((x, i) => k.cyl(`Knob ${i + 1}`, { at: [x + BODY.slotLength / 2, bodyY, BOARD.thin], r: KNOB.radius, h: KNOB.height, mat: "black" }))),
  ];
});
