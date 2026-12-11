import { assemble } from "../../../kit/model.mjs";
import { FAUCET_RISE, faucet } from "../../../kit/fixtures.mjs";

const WALL = 0.05; // the rim and sides
const FLOOR = 0.12;
const DRAIN = { radius: 0.03, fromFoot: 0.15 };
const KNOB = { radius: 0.02, height: 0.03, spacing: 0.1 };
const FAUCET_REACH = 0.16;

export const meta = {
  id: "bathtub",
  name: "Bathtub",
  category: "Interior design",
  pack: "Bathroom",
  tags: ["bathroom", "bathtub", "tub", "bath", "fixture", "alcove"],
  description: "An alcove bathtub: a hollow porcelain tub with a flat rim, a drain and a chrome faucet with two knobs at the head. 1.52 x 0.76 m and 56 cm tall by default (the 5 ft standard).",
  params: {
    length: { default: 1.52, min: 1.2, max: 2.1, unit: "m" },
    width: { default: 0.76, min: 0.65, max: 1, unit: "m" },
    height: { default: 0.56, min: 0.4, max: 0.7, unit: "m" },
  },
  size: (p) => [p.length, p.width, p.height + FAUCET_RISE],
};

export const variants = {
  default: { params: {}, requests: ["a bathtub", "a standard 5 foot alcove bathtub", "a 1.52 m bathtub with a faucet"] },
  large: { params: { length: 1.8, width: 0.8 }, requests: ["a large 1.8 m bathtub", "a roomy 6 foot bath with a faucet"] },
  soaker: { params: { length: 1.7, width: 0.85, height: 0.62 }, requests: ["a deep soaker tub, 1.7 m long", "a deep bathtub 62 cm tall and 85 cm wide"] },
};

export const build = (input) => assemble(meta, input, (k, { length, width, height }) => {
  const headX = length / 2 - WALL / 2; // the faucet stands on the head-end rim
  return [
    k.box("Tub", { at: [0, 0, 0], size: [length, width, height], mat: "porcelain", top: [{ type: "recess", inset: WALL, depth: height - FLOOR, floor: "porcelain", x: -length / 2 + DRAIN.fromFoot, y: 0, drain: DRAIN.radius }] }),
    faucet(k, { at: [headX, 0, height], reach: FAUCET_REACH, along: "x" }),
    k.group("Knobs", ...[-1, 1].map((side) => k.cyl("Knob", { at: [headX, side * KNOB.spacing, height], r: KNOB.radius, h: KNOB.height, mat: "chrome" }))),
  ];
});
