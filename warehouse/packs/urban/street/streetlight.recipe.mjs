import { assemble } from "../../../kit/model.mjs";

const BASE_RADIUS = 0.17;
const BASE_HEIGHT = 0.5;
const POLE_FOOT_RADIUS = 0.1;
const POLE_TIP_RADIUS = 0.06;
const ARM_RADIUS = 0.04;
const ARM_DROP = 0.25; // the arm joins the pole this far below its top
const HEAD_SIZE = [0.7, 0.3, 0.14];
const HEAD_BACK_SET = 0.15; // the head's centre sits this far short of the arm's end
const LENS_SIZE = [0.6, 0.24, 0.02];
const HEAD_OVERHANG = HEAD_SIZE[0] / 2 - HEAD_BACK_SET;

export const meta = {
  id: "streetlight",
  name: "Streetlight",
  category: "Urban",
  pack: "Street",
  tags: ["street", "lamp", "light", "pole", "road", "lighting"],
  description: "A tapered steel pole on a concrete base with a curved-over arm and a flat luminaire. 6 m tall with a 1.5 m arm by default.",
  params: {
    height: { default: 6, min: 3, max: 12, unit: "m" },
    arm: { default: 1.5, min: 0.5, max: 3, unit: "m" },
  },
  size: (p) => [BASE_RADIUS + p.arm + HEAD_OVERHANG, Math.max(2 * BASE_RADIUS, HEAD_SIZE[1]), p.height],
};

export const variants = {
  default: { params: {}, requests: ["a streetlight", "a 6 m street lamp with an arm", "a city street light pole with a 1.5 m arm"] },
  pedestrian: { params: { height: 4, arm: 0.8 }, requests: ["a short pedestrian street lamp, 4 m", "a 4 m lamp post with a small arm"] },
  highway: { params: { height: 10, arm: 2.5 }, requests: ["a tall 10 m highway light", "a big road lamp, 10 m high with a 2.5 m arm"] },
};

export const build = (input) => assemble(meta, input, (k, { height, arm }) => {
  const armZ = height - ARM_DROP, headZ = armZ - ARM_RADIUS - HEAD_SIZE[2];
  const headX = arm - HEAD_BACK_SET;
  return [
    k.cyl("Base", { at: [0, 0, 0], r: BASE_RADIUS, h: BASE_HEIGHT, mat: "concrete" }),
    k.frustum("Pole", { at: [0, 0, BASE_HEIGHT], r1: POLE_FOOT_RADIUS, r2: POLE_TIP_RADIUS, h: height - BASE_HEIGHT, mat: "steel" }),
    k.cyl("Arm", { at: [0, 0, armZ], r: ARM_RADIUS, h: arm, axis: "x", mat: "steel" }),
    k.group("Luminaire",
      k.box("Housing", { at: [headX, 0, headZ], size: HEAD_SIZE, mat: "steel" }),
      k.box("Lens", { at: [headX, 0, headZ - LENS_SIZE[2]], size: LENS_SIZE, mat: "lampGlow" })),
  ];
});
