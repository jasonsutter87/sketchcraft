import { assemble } from "../../../kit/model.mjs";

const LUMBER = { width: 0.089, thickness: 0.038 }; // a 2x4
const SPLAY = 0.22; // each leg's foot stands this far from the beam's centre line
const BRACE = { height: 0.06, at: 0.22 }; // the crossbar between a leg pair, this far above the floor
const LEG_INSET = 0.1; // from the beam's ends

export const meta = {
  id: "sawhorse",
  name: "Sawhorse",
  category: "Woodworking",
  pack: "Shop furniture",
  tags: ["woodworking", "sawhorse", "trestle", "shop", "2x4", "support"],
  description: "A framing-lumber sawhorse: a 2x4 beam on two A-frame leg pairs splayed across the beam with a crossbar between each pair. 90 cm long and 65 cm tall by default.",
  params: {
    length: { default: 0.9, min: 0.5, max: 1.5, unit: "m" },
    height: { default: 0.65, min: 0.4, max: 0.9, unit: "m" },
  },
  size: (p) => [p.length, 2 * SPLAY, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a sawhorse", "a 90 cm 2x4 sawhorse", "a wooden sawhorse for the shop"] },
  low: { params: { length: 0.6, height: 0.45 }, requests: ["a low 45 cm sawhorse", "a short sawhorse for sawing boards"] },
  long: { params: { length: 1.4, height: 0.8 }, requests: ["a long 1.4 m trestle sawhorse", "a tall sawhorse for a work platform"] },
};

export const build = (input) => assemble(meta, input, (k, { length, height }) => {
  const beamZ = height - LUMBER.width, footX = length / 2 - LEG_INSET;
  const t = LUMBER.thickness / 2, legY = (z) => (SPLAY - t) * (1 - z / beamZ) + t * (z / beamZ); // a leg's centre line at height z
  return [
    k.box("Beam", { at: [0, 0, beamZ], size: [length, LUMBER.thickness, LUMBER.width], mat: "pine" }),
    ...[-1, 1].map((side) => k.group("Leg pair",
      ...[-1, 1].map((s) => k.beam("Leg", { c: side * footX, width: LUMBER.width, from: [s * (SPLAY - t), 0], to: [s * t, beamZ], t: LUMBER.thickness, mat: "pine", grounded: true })),
      k.box("Crossbar", { at: [side * footX, 0, BRACE.at], size: [LUMBER.width, 2 * legY(BRACE.at), BRACE.height], mat: "pine" }))),
  ];
});
