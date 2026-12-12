import { assemble } from "../../../kit/model.mjs";

const CASE_DEPTH = 0.04;
const FACE = { inset: 0.015, depth: 0.006 };
const HAND = { thickness: 0.004, hour: { width: 0.014, share: 0.5 }, minute: { width: 0.01, share: 0.8 }, hourAngle: 305, minuteAngle: 60 }; // degrees clockwise from 12; this is ten past ten
const TICK = { width: 0.008, share: 0.12, ring: 0.88 };
const HOURS = 12;
const PIN_RADIUS = 0.01;
const FRAMES = ["walnut", "black", "brass", "paintedWhite"];
const DEPTH = CASE_DEPTH + FACE.depth + 3 * HAND.thickness; // the marks, the hour hand and the minute hand are each a layer thick

export const meta = {
  id: "wall-clock",
  name: "Wall clock",
  category: "Interior design",
  pack: "Decor",
  tags: ["decor", "clock", "wall clock", "time", "round clock", "wall"],
  description: "A round wall clock: a deep case round a white face with twelve hour marks and two hands showing ten past ten. 30 cm across by default, hung with its bottom edge 1.5 m up. The back is flat against the wall plane (y = 0). Choose the case.",
  params: {
    diameter: { default: 0.3, min: 0.15, max: 0.8, unit: "m" },
    frame: { default: "walnut", options: FRAMES },
    hangHeight: { default: 1.5, min: 1, max: 2.2, unit: "m" },
  },
  size: (p) => [p.diameter, DEPTH, p.diameter],
};

export const variants = {
  default: { params: {}, requests: ["a wall clock", "a round 30 cm wall clock with a walnut case", "a simple clock for the kitchen wall"] },
  large: { params: { diameter: 0.5, frame: "black", hangHeight: 1.8 }, requests: ["a large 50 cm black wall clock", "a big round clock for the hall"] },
  small: { params: { diameter: 0.2, frame: "brass" }, requests: ["a small brass wall clock", "a 20 cm round clock"] },
};

export const build = (input) => assemble(meta, input, (k, { diameter, frame, hangHeight }) => {
  const r = diameter / 2, zc = hangHeight + r, faceR = r - FACE.inset, faceY = -CASE_DEPTH - FACE.depth;
  const spin = (angle) => ({ center: [0, 0, zc], axis: [0, 1, 0], angle: -angle });
  const hand = (name, spec, y, angle) => k.box(name, { at: [0, y, zc], size: [spec.width, HAND.thickness, spec.share * faceR], mat: "black", rot: spin(angle) });
  return [
    k.cyl("Case", { at: [0, -CASE_DEPTH, zc], r, h: CASE_DEPTH, axis: "y", mat: frame }),
    k.cyl("Face", { at: [0, faceY, zc], r: faceR, h: FACE.depth, axis: "y", mat: "white" }),
    k.group("Hour marks", ...Array.from({ length: HOURS }, (_, i) => k.box(`Mark ${i + 1}`, { at: [0, faceY - HAND.thickness / 2, zc + TICK.ring * faceR - TICK.share * faceR], size: [TICK.width, HAND.thickness, TICK.share * faceR], mat: "black", rot: spin((i * 360) / HOURS) }))),
    k.group("Hands",
      hand("Hour hand", HAND.hour, faceY - HAND.thickness * 1.5, HAND.hourAngle),
      hand("Minute hand", HAND.minute, faceY - HAND.thickness * 2.5, HAND.minuteAngle),
      k.cyl("Pin", { at: [0, faceY - 3 * HAND.thickness, zc], r: PIN_RADIUS, h: HAND.thickness, axis: "y", mat: "black" })),
  ];
});
