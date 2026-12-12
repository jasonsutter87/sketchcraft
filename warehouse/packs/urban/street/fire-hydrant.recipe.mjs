import { assemble } from "../../../kit/model.mjs";

// All lengths below are for a 75 cm hydrant; the recipe scales them to `height`.
const REFERENCE_HEIGHT = 0.75;
const FLANGE = { r: 0.15, h: 0.07 };
const BARREL = { r: 0.11, to: 0.5 };
const BONNET = { r1: 0.12, r2: 0.08, to: 0.62 };
const CAP = { r: 0.06, to: 0.7 };
const NUT = { size: 0.05, to: REFERENCE_HEIGHT };
const SIDE_NOZZLE = { r: 0.05, z: 0.38, from: 0.08, length: 0.17, capR: 0.06, capLength: 0.03 };
const FRONT_NOZZLE = { r: 0.065, z: 0.3, from: 0.09, length: 0.17, capR: 0.075, capLength: 0.035 };
const SIDE_REACH = SIDE_NOZZLE.from + SIDE_NOZZLE.length + SIDE_NOZZLE.capLength;
const FRONT_REACH = FRONT_NOZZLE.from + FRONT_NOZZLE.length + FRONT_NOZZLE.capLength;

export const meta = {
  id: "fire-hydrant",
  name: "Fire hydrant",
  category: "Urban",
  pack: "Street",
  tags: ["street", "hydrant", "fire", "safety", "sidewalk", "water"],
  description: "A red dry-barrel fire hydrant with two side outlets, a front pumper outlet, a domed bonnet and a pentagon operating nut. 75 cm tall by default.",
  params: { height: { default: REFERENCE_HEIGHT, min: 0.5, max: 1, unit: "m" } },
  size: (p) => { const s = p.height / REFERENCE_HEIGHT; return [2 * SIDE_REACH * s, (FRONT_REACH + FLANGE.r) * s, p.height]; },
};

export const variants = {
  default: { params: {}, requests: ["a fire hydrant", "a red street hydrant, 75 cm tall", "a sidewalk fire hydrant with three outlets"] },
  short: { params: { height: 0.6 }, requests: ["a short 60 cm fire hydrant", "a small red hydrant"] },
  tall: { params: { height: 0.95 }, requests: ["a tall 95 cm fire hydrant", "a big red hydrant, almost a meter high"] },
};

export const build = (input) => assemble(meta, input, (k, { height }) => {
  const s = height / REFERENCE_HEIGHT;
  const nozzle = (name, spec, axis, sign) => {
    const at = (distance) => (axis === "x" ? [sign * distance, 0, spec.z * s] : [0, sign * distance, spec.z * s]);
    // a cylinder grows toward +axis, so a nozzle on the negative side starts at its far end
    const start = (from, length) => at(sign > 0 ? from : from + length);
    return k.group(name,
      k.cyl("Pipe", { at: start(spec.from * s, spec.length * s), r: spec.r * s, h: spec.length * s, axis, mat: "signalRed" }),
      k.cyl("Cap", { at: start((spec.from + spec.length) * s, spec.capLength * s), r: spec.capR * s, h: spec.capLength * s, axis, mat: "steel" }));
  };
  return [
    k.cyl("Flange", { at: [0, 0, 0], r: FLANGE.r * s, h: FLANGE.h * s, mat: "signalRed" }),
    k.cyl("Barrel", { at: [0, 0, FLANGE.h * s], r: BARREL.r * s, h: (BARREL.to - FLANGE.h) * s, mat: "signalRed" }),
    k.frustum("Bonnet", { at: [0, 0, BARREL.to * s], r1: BONNET.r1 * s, r2: BONNET.r2 * s, h: (BONNET.to - BARREL.to) * s, mat: "signalRed" }),
    k.cyl("Top cap", { at: [0, 0, BONNET.to * s], r: CAP.r * s, h: (CAP.to - BONNET.to) * s, mat: "signalRed" }),
    k.box("Operating nut", { at: [0, 0, CAP.to * s], size: [NUT.size * s, NUT.size * s, (NUT.to - CAP.to) * s], mat: "steel" }),
    nozzle("Left outlet", SIDE_NOZZLE, "x", -1),
    nozzle("Right outlet", SIDE_NOZZLE, "x", 1),
    nozzle("Pumper outlet", FRONT_NOZZLE, "y", -1),
  ];
});
