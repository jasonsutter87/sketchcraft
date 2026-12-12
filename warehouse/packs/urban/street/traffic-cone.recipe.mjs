import { assemble } from "../../../kit/model.mjs";

const BASE_THICKNESS = 0.03;
const STANDARD_HEIGHT = 0.7; // the usual road cone; everything else scales from it
const BASE_RATIO = 0.36 / STANDARD_HEIGHT; // a 70 cm cone stands on a 36 cm square
const FOOT_RATIO = 0.14 / STANDARD_HEIGHT; // body radius at the base (28 cm across)
const TIP_RATIO = 0.03 / STANDARD_HEIGHT; // body radius at the tip (6 cm across)
// the body from bottom to top, as [start, end] fractions of its height, and its colour: a 150 mm and a 100 mm reflective collar
const BANDS = [[0, 0.38, "safetyOrange"], [0.38, 0.6, "white"], [0.6, 0.72, "safetyOrange"], [0.72, 0.88, "white"], [0.88, 1, "safetyOrange"]];

export const meta = {
  id: "traffic-cone",
  name: "Traffic cone",
  category: "Urban",
  pack: "Street",
  tags: ["road", "safety", "cone", "construction", "traffic"],
  description: "An orange road cone on a square rubber base with two white reflective collars. 70 cm is the standard on-road size.",
  params: { height: { default: STANDARD_HEIGHT, min: 0.3, max: 1.1, unit: "m" } },
  size: (p) => [p.height * BASE_RATIO, p.height * BASE_RATIO, p.height],
};

export const variants = {
  default: { params: {}, requests: ["a traffic cone", "an orange road cone 70 cm tall", "a 70 cm safety cone with two white stripes"] },
  small: { params: { height: 0.45 }, requests: ["a small traffic cone 45 cm tall", "a short orange parking cone"] },
  tall: { params: { height: 0.9 }, requests: ["a tall 90 cm highway traffic cone", "a large orange road cone, 0.9 m high"] },
};

export const build = (input) => assemble(meta, input, (k, { height: h }) => {
  const base = h * BASE_RATIO, bodyH = h - BASE_THICKNESS, r1 = h * FOOT_RATIO, r2 = h * TIP_RATIO;
  const radiusAt = (t) => r1 + (r2 - r1) * t;
  return [
    k.box("Base", { at: [0, 0, 0], size: [base, base, BASE_THICKNESS], mat: "black" }),
    k.group("Body", ...BANDS.map(([from, to, mat], i) =>
      k.frustum(`Band ${i + 1}`, { at: [0, 0, BASE_THICKNESS + from * bodyH], r1: radiusAt(from), r2: radiusAt(to), h: (to - from) * bodyH, mat }))),
  ];
});
